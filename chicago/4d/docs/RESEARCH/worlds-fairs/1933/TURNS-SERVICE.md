# A circuit on Flying Turns

Find **Flying Turns entrance** under **Go to**, or walk in on the north side of the ticket booth. Use **Interact** near the rear railing. From the first seat of the middle car, watch the two cars ahead turn around the lake end, climb the long incline and disappear over the high turn. The train returns to the same shed. The exit leads back to the entrance canopy.

## What the evidence supports

The [official guide and photographs](RIDES.md#flying-turns) describe the attraction and show parts of its exterior. [Sanborn sheet 3](https://www.loc.gov/resource/g4104cm.g017901933/?sp=3) establishes the wood troughs and their elevation range. The [station study](FLYING-TURNS.md) identifies the small covered area at the east end.

[Roller Coaster DataBase, entry 3469](https://rcdb.com/3469.htm) reports five cars in a train, with three people seated one behind another in each. It dates the attraction at the fair from May 27, 1933 and records its later move to Riverview. See the [source record](../../../../data/sources/rcdb_3469_flying_turns_1933.json) for the limits of this later account. A circuit illustrates the ride in its first season. Whether the machinery ran at any particular hour on July 1 remains unknown.

No close view of the fair cars was available for this reconstruction. The low tapered bodies, handgrips, wheel assemblies, cushions and red paint with cream and gold bands are estimates. Each car is about 2 m long and 0.8 m wide. The shared bench has three cushion positions. The five cars and four couplings follow the existing [reconstructed course](../../../../renderers/web/js/rides-1933.js).

The public entrance is about 48 m from the inferred loading island. Visitors transfer from the ticket lane to the stationary train. The intervening route, the lift mechanism and the exact position of the boarding gate remain unresolved. The painted iron race up the steep straight illustrates a possible lift.

## Motion and checks

The [renderer](../../../../renderers/web/js/turns-service-1933.js) places each car on the same closed curve used to build the track. Each pitches independently over the summit. The roll follows the slope of the trough bed and flattens near the island. The train uses a single speed derived from the average height of all five cars. The motion approximates rolling losses, eases before the tightest turns and brakes into the station. The model constrains each car to the centreline. Lateral sliding against the trough walls remains unmodeled.

| Model measurement | Value |
| --- | ---: |
| Gate position in scene metres | 2222.64 east, 4375.35 south |
| Stop time without boarding | 12 s |
| Moving time | about 64 s |
| Lift speed | 2.35 m/s |
| Maximum speed | about 9.4 m/s |
| Rise from loading position | about 10.2 m |

These values describe the animation. The historical speed, schedule and number of trains in service remain unknown.

From the 4D directory, run `node tools/test_flying_turns_1933.mjs` for the public lanes and stationary track, then `node tools/test_turns_service_1933.mjs` for a full circuit. The second test checks the seat against its car, both ends of the couplings, clearance above and below the rider, the return to the same stop and boarding after a wait in both rendering modes.
