# A ride on Lindy Loop and Bozo

In **Go to**, choose **Lindy Loop landing** or **Bozo landing**. From the Midway, Lindy’s seven steps and Bozo’s inclined walk lead to the same two places. On the upper landing use **Interact** to board. If the train is out on the ring, **Wait and board** brings the next departure to the gate. Look to the side as the car passes Flying Turns. Request **Get off at next stop** while moving to return to the landing when the circuit finishes.

## Reading the photographs

The [Midway study](RIDES.md#lindy-loop-and-bozo) locates each ring on April Sanborn sheet 3. The [official guide, p. 218](https://archive.org/details/officialguideboo00centu/page/n231/mode/1up) names both attractions. [The Billboard, June 3, 1933, p. 61, column 3](https://archive.org/details/sim_billboard_1933-06-03_45_22/page/n60/mode/1up) places them under Maynes & Illions. These sources support their presence for the fair. They cannot establish the dispatches on July 1.

* In the [Library of Congress street view](https://www.loc.gov/pictures/item/2017658565/), enlarge x 1190–1534, y 469–626 of the 1536 × 1079 scan. Lindy’s pale sweeps curve up beside a broad opening. Individual bulbs trace the dark front of each hood. The model gives the openings raised metal trim and puts the bulbs on the moving arches.
* In the [1933 postcard](https://www.loc.gov/pictures/item/2025665694/), compare x 1530–2250, y 1060–1470 of the 3387 × 2201 scan. The larger ring has alternating panels and a raised approach from one side. Its scalloped outline continues around the central enclosure. The model follows Bozo’s existing rising deck with two rails.

## Motion in the reconstruction

| Ride | Landing, metres east and north | Cars | Running time | Laps |
| --- | --- | ---: | ---: | ---: |
| Lindy Loop | 2175.88, −4350.08 | 10 | 30 s | 3 |
| Bozo | 2185.71, −4376.58 | 28 | 34 s | 2 |

Each train pauses for 11 seconds with the gate open. Closing and opening take a second each. The train eases into and out of the run over four seconds at either end. The landing waits for the visitor to finish stepping aboard or off. A full circuit brings the same car back to the gate. One car in each train offers the passenger position.

The count, speed, direction, gate mechanism, paint, seating and undercarriages are estimates. The [car geometry and motion](../../../../renderers/web/js/midway-service-1933.js) use the [existing ride plans](../../../../renderers/web/js/midway-rides-1933.js). Each seat follows its car’s moving frame. Bozo’s cars pitch independently with their axles on the two rises. The passenger faces 47° outward from the tangent to see the exhibits past the next hood.

Run `node tools/test_midway_service_1933.mjs` and `node tools/test_midway_rides_1933.mjs` from `chicago/4d`. They check both detail settings, the moving eye against the actual rendered car transforms, a full trip back to the same gate, the waiting option, the landing heights and pedestrian routes.
