# Riding the Lagoon boats on July 1, 1933

Walk down the gangway to the end of a float. Choose **Board the launch** from **Interact**. If the launch is away, **Wait and board the launch** brings the next arrival to the float. Request **Get off at next stop** on the water or step off while alongside. The passenger returns to the boarding point on that landing. At the Electrical Building Water Gate, cross the deck of the moored motorboat and board the gondola for a short return trip.

## Evidence and interpretation

The [official guide, printed p. 195](https://archive.org/details/officialguideboo00centu/page/n208/mode/1up), names five shuttle stops and gives the fare as 15 cents per stop. It describes round trips on both lagoons in the afternoon and evening. It also quotes a gondola hire rate of $2 an hour per person, with a 50-cent minimum for 15 minutes. The [Water Gate description on p. 53](https://archive.org/details/officialguideboo00centu/page/53/mode/1up) places gondolas and motor launches under the Electrical Building pylons. See [Lagoon traffic](WATER-TRANSPORT.md) for the evidence behind the landings and the separate expedition ship.

The [photograph on p. 56](https://archive.org/details/officialguideboo00centu/page/n63/mode/1up) shows a light-sided open launch with a low wake. Five of the eight launches follow that silhouette. The three covered boats have estimated striped canvas awnings over their seats with an open aisle between the hoods. The wheel, instrument dial, screen, bench seams, fenders, gondola oar stroke and hull colours are reconstructed. Three open boats start out on the water (a third was added in T-4436 so the lagoon reads as worked; the fleet size is still unknown). All three pick up passengers at the same landings as the other five. With eight boats a full round takes about 19 minutes, and the long return leg runs a gentler profile so it still clears the Science Bridge channel between southbound boats. Visitors can ride a full circuit on any of them. The model combines the shuttle and excursion services. The guide distinguishes the fares and mentions afternoon and evening excursions, without saying whether those boats also worked the shuttle.

T-4434 turns each launch's wheel on its shaft with her rate of turn, whether or not her pilot is drawn, and it returns amidships when she runs straight. The Water Gate gondolier keeps his feet on the deck and leans from the ankles with the stroke, where before he slid fore and aft. Both motions are reconstructed (L-1933-boatmen-work-4425, revised).

## Routes in the model

The guide names the five shuttle stops in order and describes round trips “through the North and South Lagoons.” This suggests that launches could pass beneath [Science Bridge](BRIDGE-DETAIL.md). [Keystone’s view from the Court of the Hall of Science](https://calisphere.org/item/ark:/13030/kt8489p94c/) shows close uprights and braces. The picture does not settle the location, framing or dimensions of a boat passage.

In the reconstruction, launches take turns through the centre bay of the bridge. The longitudinal stringers cross above the boats. The main pile rows and transverse braces flank the opening. The smaller intermediate piles and crossed diagonals stop either side of this bay. The walking deck stays level throughout. The model gives 2.49 m from water to the lowest stringer over the boats and 2.28 m to the tallest moving awning. These figures describe the reconstruction only.

| From | To | Time underway |
| --- | --- | --- |
| North Entrance | Federal Building | 129 seconds |
| Federal Building | Hall of Science | 129 seconds |
| Hall of Science | Enchanted Island | 129 seconds |
| Enchanted Island | Venetian Bridge, west end | 129 seconds |
| Venetian Bridge, west end | North Entrance | 419 seconds |
| Electrical Building Water Gate | Water Gate by gondola | 84 seconds |

The fleet size, call order, 16-second dwell and running times are illustrative. The guide supplies no July 1 timetable. The short gondola circuit compresses the hire for the walk. Since T-4575 five more hired gondolas are out on the water, three in the South Lagoon and two in the north, each rowed round a closed loop in the open middle of its lagoon between the launches' two lines (`gondolaRounds`, at about 1 m/s). They do not call at a landing and cannot be boarded. The guide (p. 195) gives the hire at $2 a person an hour and says nothing of how many gondolas there were or where they went; the number and the loops are illustrative (L-1933-lagoon-gondolas-4575). The service test keeps every hull in the water and more than 12.5 m from every other boat at every step. The map samples the same curves that carry the boats. Each shuttle approaches parallel to its float, eases sideways against it and sheds its wake. Holding a launch for boarding holds its circuit together so another boat cannot arrive at an occupied berth or meet it in the channel.

## Checks

From `chicago/4d`, use [the service test](../../../../tools/test_launch_service_1933.mjs) alongside the landing and water checks.

```sh
node tools/test_launch_service_1933.mjs
node tools/test_lagoon_boats_1933.mjs
node tools/test_bridge_detail_1933.mjs
node tools/test_hall_of_science_1933.mjs
node tools/test_fair_hull_reflections.cjs
```

The service check walks the transfer points, casts rays to the decks and along the passenger sightlines, checks waiting and release at every stop, and follows the hulls through a complete circuit in Full and Light. At 0.2-second intervals it checks the heightfield, all three bridge footprints, the floats and the other moving vessels. Each launch passes under Science Bridge both ways. The test also measures the overhead clearance from the rendered geometry. The water test uses WebGL to check that reflections leave the previous position of a moving launch.
