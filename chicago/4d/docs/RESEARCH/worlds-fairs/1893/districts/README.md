# Englewood, Ashland Boulevard, the Union Stock Yards and the North Side, 1893

Four places outside the fair and outside downtown, each its own scene dated 1 July 1893
(T-4935). The buildings modelled one by one have their own records in `../city/`. This page
records the ground, the streets and everything between those buildings.

| Scene | Opens at | Plan it stands on | Modelled places |
| --- | --- | --- | --- |
| `1893_englewood` | 63rd and Wallace streets | Sanborn, 1895, volume 15 | Holmes building, its row of shops, Holton drugstore |
| `1893_ashland` | Ashland Boulevard and Jackson Street | Sanborn, 1917, volume 7, checked against Robinson 1886 and views of 1898 | Harrison house |
| `1893_stock_yards` | The gate on Exchange Avenue | Rascher atlas, August 1891 | Gate, Exchange Building, pens, sales stables, Transit House, packing houses |
| `1893_north_side` | Dearborn Avenue and Michigan (now Hubbard) Street | Sanborn, 1906, and Robinson, 1886 | Criminal Court House, County Jail |

## Where they stand

All four use the project datum. Each plan is set on streets or a building that survive, from the
Census street file (`census_tiger_1893_districts_2027`) or the present outline of the gate
(`osm_union_stock_yards_gate_2027`).

| Scene | Origin | East, north (m) | Turn | Accuracy | Grade (m) |
| --- | --- | --- | --- | --- | --- |
| Englewood | Lot corner south-west of 63rd and Wallace | -259.5, -11877.0 | 0.79° | 3 m | 5.0 |
| Ashland | Lot corner south-west of Ashland and Jackson | -2407.4, -1002.1 | 0.85° | 2 m | 3.9 |
| Stock yards | Middle of the gate's main arch, east face | -930.5, -7554.75 | 0.60° | 2 m | 3.6 |
| North Side | Lot corner north-west of Dearborn and Michigan | 682.8, 374.7 | 0.65° | 3 m | 4.4 |

- **Englewood.** North and south, the plan follows the present centreline of 63rd Street. East and
  west it follows Lowe and Parnell avenues, which agree with the sheets within 3 m; 64th Street
  agrees within 4 m. Wallace was moved when the railroad was raised. It now lies 11 m west of its
  place on the sheets, so it was not used.
- **Ashland.** Adams and Van Buren streets fall within 2 m of their present lines.
- **Stock yards.** Halsted Street falls within 4 m of its place in the atlas.

The grade is the mean of present street readings from the 3D Elevation Program (1 m), taken within
a few blocks: 4.96 to 5.61 m in Englewood, 3.77 to 4.19 m on Ashland, 3.56 to 3.87 m at the yards.
Each district is one flat plain. **No survey of 1893 was read.** In Englewood the walk north of 63rd
Street lies 0.43 m lower than the walk in front of the Holmes building, as the photographs of 1895
show.

- **North Side** (T-4958). The widths of the streets are printed on both maps, so their present
  centrelines fix the corner. Storeys between Clark and Dearborn are those of 1906; elsewhere they are
  a guess. Its choices are in `L-1893-north-side-4958`. The downtown scene stops at the river.

## What the plans give and what is supplied

The plans give the outline, number of storeys and wall material of 484 buildings in Englewood, 119
on Ashland and 57 at the yards, and the lines of walks, tracks and lots. An outline that a modelled
building replaces is left out.

Supplied, and recorded in `docs/LIBERTIES.md` under `L-1893-districts-fabric-4935`:

- every front, window, roof slope, porch and colour of those plain buildings;
- houses beyond the edge of the plans, on today's street lines, so that streets do not end in a field;
- widths of walks and roads where a sheet gives none, fences, lumber piles, trees, and lamps and
  poles past those in the photographs;
- the number of people on the walks and the ways they go. They wear the clothes of the fair's visitors;
- where each animal stands in the pens.

Some Englewood buildings on the 1895 sheets may not have stood in July 1893. No permit was read.

The sheep pens are empty because the project has no sheep. Today's street file stops at about 39th
Street, so the compass says "not on our map of today" in Englewood and at the yards.

## What runs on the streets and tracks

Recorded under `L-1893-district-transport-4935`. Everything reuses the horses, drivers, engines and
coaches of the 1871 city; the 1893 bodies are new.

| Scene | Runs | Source |
| --- | --- | --- |
| Englewood | Chicago City Railway electric motor car and trailer on 63rd Street, both ways | Street Railway Review, vol. 3, 1893: August number, pp. 671, 685-688; council leave of 23 February 1893 |
| Englewood | Passenger trains both ways and a freight in Wallace Street, with the crossing gates | Tracks, platform and gates from the 1895 sheets and photographs; trains chosen |
| Englewood | Delivery wagons, buggies, a farm wagon | Chosen |
| Ashland | Closed carriages and buggies; no street cars, because no source puts any there | Chosen |
| Stock yards | Drovers' and packers' wagons, buggies; a cattle train at the shipping pens | Tracks and pens from the atlas of 1891; the rest chosen |

**Unsettled:** the day electric cars replaced horse cars on 63rd Street west of Wentworth Avenue.
They were there by 31 July 1893, and the scene takes them as running on 1 July. No boarding house in
these blocks was found by name in a directory, the sheets or a newspaper, apart from the Hotel Kent
at 6311 Parnell Avenue on the 1895 sheet.

## How it is built

- `generators/district_1893_emit.py` writes the three grounds.
- `tools/build_district_contexts_1893.py` turns the plans in `data/city_places_1893/` into
  `data/context/1893_*.json`; `--check` fails on drift.
- `renderers/web/js/districts-1893.js` is the one list of these scenes.
- `renderers/web/js/city-fabric-1893.js` draws streets and plain buildings, merged by ground tile.
- `renderers/web/js/stock-yards-herds-1893.js` draws cattle and hogs, `city-people-1893.js` the walkers.
- `tools/district_traffic_1893.py` lays out the rounds, lines and times; `renderers/web/js/district-traffic-1893.js`
  runs them through `horse-railway-1871.js` and `trains-1871.js`. Wagon bodies are in `road-wagons-1893.js`,
  street cars and stock cars in `rail-stock-1893.js`.

## What it costs to draw

Triangles in one whole frame of the published app, read at the named stands on 2 January 2027
(desktop 1280×800 at full detail, phone 390×780 at light detail).

| Scene | Full, before the traffic | Full | Light, before | Light |
| --- | --- | --- | --- | --- |
| Englewood | 482,000 to 613,000 | 673,000 to 812,000 | 199,000 to 203,000 | 193,000 to 281,000 |
| Ashland | 377,000 to 468,000 | 398,000 to 523,000 | 114,000 to 158,000 | 115,000 to 158,000 |
| Stock yards | 1,200,000 to 1,314,000 | 1,315,000 to 1,530,000 | 135,000 to 167,000 | 150,000 to 211,000 |

With the same traffic on both, a phone keeps fewer wagons and men built near by and draws the rest as
pictures. The ceilings are 3,630,000 at full detail and 1,305,000 at light.

At the yards, the cattle and hogs are about a third of the full count and the fences of the pens
most of the rest. A phone draws about a hundred animals.
