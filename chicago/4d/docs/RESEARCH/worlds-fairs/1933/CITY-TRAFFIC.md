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

- **Vehicles.** The models are Model A–like sedans and coupes and a Model AA stake truck.
  The colours, counts and spacing are chosen, not recorded: about one moving car every
  190 m of lane on through streets and every 380 m elsewhere, with 16% trucks. Parked cars
  stand at the kerb, more of them on the shopping streets.
- **Streetcars.** There is about one car every 420 m of track each way. Each car stops at
  the near side of every crossing for 6–16 s. It turns back at the edge of the modelled city
  by a crossover, after a 25–45 s stand. Overhead wire is at 5.6 m, with span wires and
  poles every 36 m.
- **Right of way.** Traffic keeps right. Cross streets give way to through streets and to
  streetcars. A vehicle turning a corner, or turning round at the end of a street, has the
  crossing to itself. Cars turn round 16 m or more short of a crossing where their street
  ends. Vehicles stop for people and for the visitor in their lane.
- **People.** Their places, numbers, hours out, pace and dress are chosen. They walk the
  blocks there and back, stand at shop doors and at streetcar corners, and stand in front of
  houses (in place of porches and stoops). Their dress comes from the fair's 1933 clothing
  (`fair-wardrobe-1933.js`).

## Not yet done

- Chicago Motor Coach double-deck buses on Michigan Avenue and South Park Avenue.
- The Cermak and Indiana cars over the 23rd Street viaduct to the fair entrances (the
  viaduct is not modelled). The extension of route 12 into Grant Park came on 1 August 1933,
  after the scene date.
- Turning traffic at crossings (each car keeps to its own street); wheels that turn;
  headlamps after dark; riders boarding and alighting.
