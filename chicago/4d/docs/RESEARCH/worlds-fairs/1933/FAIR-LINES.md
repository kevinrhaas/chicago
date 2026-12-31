# Waiting at the 1933 fair · T-4755

Nine short lines use the [shared visitor cast](VISITORS.md) and the existing 23rd Street queue movements. The front visitor turns away, people advance at staggered intervals and a new arrival joins at the back. The simulation clock determines which shows are admitting visitors. Elapsed time moves each line, so it also advances when the scene stays at 9:15 a.m.

These are illustrative groups for the July 1 scene. A period source can establish the service or the existence of a wait without showing where a particular line ended. Keep the [T-4750 walking review](SIDEWALK-CLEARANCE.md) as the baseline.

## See the queues in the scene

| Site | When to look | What to look for |
| --- | --- | --- |
| Soldier Field | 9:15 a.m. | Three places beside the rope at each of the two Greyhound stops. Look for the NORTH GATE and SOUTH GATE boards. |
| North Entrance | 9:15 a.m. | Two active files at the curved and drive-side counters. Three other windows stay clear for walk-ups. |
| 31st Street | 10:30 a.m. | Two lines following the booth fronts, leaving the way off the viaduct clear. |
| Adler Planetarium | 9:50 a.m. | Seven places curving along the north side of the west approach. The full stair and both pool walks stay open. |
| GE House of Magic | 10:30 a.m. | Eight places under the canopy in front of the semicircular Electrical hall. |
| Wings of a Century | 6:45 p.m. | Six places and an usher at the north end of the promenade screen, away from the railroad and the aisle. |

## Views from the app

The Light renderer shows the new boarding areas on opposite sides of the express lane. At the start of the simulation a coach waits on the southbound side.

| Southbound at Soldier Field | Northbound at Soldier Field |
| --- | --- |
| ![South Gate sign, dime turnstile and queue beside the coach](fair-lines/stadium.jpg) | ![North Gate sign, queue and return of the express lane fence](fair-lines/stadium_back.jpg) |

| North Entrance | 31st Street |
| --- | --- |
| ![Visitors approaching the North ticket window](fair-lines/north.jpg) | ![Visitors waiting along the 31st Street booth](fair-lines/31st.jpg) |

| Adler Planetarium | GE House of Magic |
| --- | --- |
| ![Morning lecture queue to one side of the steps](fair-lines/adler.jpg) | ![Visitors under the Electrical hall canopy](fair-lines/magic.jpg) |

### Wings of a Century before the first evening show

![The usher and early arrivals at the promenade screen](fair-lines/wings.jpg)

## What the sources establish

### Greyhound and admission gates

The [Official Guide, pp. 143–144](https://archive.org/details/officialguideboo00centu/page/n154/mode/2up) shows rope stanchions and describes the fenced express lane. [Bartley, June 1933, p. 9](https://www.lib.uchicago.edu/ead/pdf/century0515.pdf#page=10) describes dime turnstiles. [Sanborn image 1](https://www.loc.gov/resource/g4104cm.g017901933/?sp=1) places the lane by Soldier Field. The positions of the two stops, handrails, lettering, coin mechanisms and apron outlines are reconstructed.

The two aprons displace a hedge from the boarding area. The west return meets the last stanchion. The east fence ends eight metres earlier and turns toward the northbound fare post. The five crossing widths stay open, including the colonnade and the Swedish and Czechoslovak approaches. Other sections of the express lane still lack evidence for a continuous rail alignment. Seven of the 35 directional boarding points now have stop furniture. Payment and boarding retain the existing [bus service](BUS-SERVICE.md) behavior.

[Lohr, p. 208](https://archive.org/details/fairmanagement00lohrrich/page/208/mode/1up) describes inclined Percy three-bar turnstiles recording gate admissions. The [North and 31st Street plans](ENTRANCES.md) position the booths. The four collection lanes follow staffed windows. Rail dimensions, paint, which particular windows had lines and how many people waited are estimates. The arms are shown at rest with clearance through the lane. The model does not rotate the bars or record fares.

### Lectures, demonstrations and the pageant

- [Adler](https://archive.org/details/officialguideboo00centu/page/43/mode/1up) admitted visitors hourly. [Lohr, p. 171](https://archive.org/details/fairmanagement00lohrrich/page/171/mode/1up) recalls long queues by 10 a.m. and forty-minute intervals in busy months. The exact July 1 timetable is unresolved. The scene uses hourly lectures from 10 a.m. to 5 p.m. with a line starting half an hour before each lecture.
- [GE](https://archive.org/details/officialguideboo00centu/page/215/mode/2up) adjoined the House of Magic on the tour from Westinghouse toward the red staircase. [Lohr, p. 135](https://archive.org/details/fairmanagement00lohrrich/page/135/mode/1up) describes frequent shows and long waits. The scene uses the first court door south of center and the regular 9 a.m. to 10 p.m. visitor hours. The auditorium door is unconfirmed and the queue could have been indoors. There is no new outdoor rail.
- [Wings of a Century](https://archive.org/details/officialguideboo00centu/page/n233/mode/1up) charged 40 cents for adults and 25 cents for children. The guide lists evening shows at 7, 8 and 9. Each line forms 25 minutes before curtain. Adler and Wings both admit stragglers for three minutes. The [grandstand study](PAGEANT.md) establishes the promenade screen, but the location of the usher and line is inferred. No ticket office or performance is implied by this placement.

Lohr's 1952 account covers both seasons. The scene uses the 1933 programme and plans for the exhibits and routes. It makes no additions specific to 1934.

## Verification

From the 4D directory run the following with Node.

- `tools/test_gate_arrivals_1933.mjs` and `tools/test_edges_1933.mjs` check the buyer movements, rails, three arms and clearance through the lanes.
- `tools/test_fair_buses_1933.mjs` and `tools/test_bus_service_1933.mjs` check fare posts, passenger paths, crossings and coach clearance.
- `tools/test_fair_people_1933.mjs` checks show periods, the changing head of each line and spacing on the common visitor source.
- `tools/test_fair_strollers_1933.mjs` in default and `--full` modes checks the admission paths against the Saturday crowd. The generator reserves the entire waiting file, even when the show is closed.
- `tools/test_fair_routes_1933.mjs` walks the fair routes and rounded variants both ways in Light and Full.
