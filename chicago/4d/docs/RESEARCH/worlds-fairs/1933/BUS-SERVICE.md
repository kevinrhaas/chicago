# Riding the Greyhound auto-liners on July 1, 1933

At **North Entrance · mainland** the bus turns into the Soldier Field lane. At **North Entrance · island** it crosses the lagoon and passes Adler Planetarium. Choose a stop in Go to, then Interact to board or wait for the next coach. The seat faces the open side of the bus. Ask to get off during the journey and the bus takes you to the next stop.

This extends the [original vehicle study](GREYHOUND.md). Fourteen moving coaches replace the eight parked examples (eight until T-4575). Ten run on the mainland and four serve Northerly Island. The round-7 audit found Leif Eriksen Drive and the lanes beside it nearly bare of the trailer coaches the guide photographs; the number in service on July 1 is not recorded, and fourteen is illustrative (L-1933-greyhound-fleet-4575). The 35 boarding positions include both directions at several places. They are a reconstruction of convenient stops. No complete July timetable or station list has been found.

## What the records establish

* In the [Official Guide, pp. 143–144](https://archive.org/details/officialguideboo00centu/page/n154/mode/1up), the fair reports **60** purpose-built auto-liners of up to **100 passengers** each. It describes the lengthwise outward-facing seats, the fenced mainland speed lane, the separate east departure and the slower island service. The photograph on p. 143 shows openings in the low side panels, a striped roof edge and paired hounds.
* The [foldout map](https://archive.org/details/officialguideboo00centu/page/n6/mode/1up) uses hatching for the two lines. Printed p. 195 gives the endpoints at the south end of the grounds and the island end of Venetian Bridge, the route by Adler, and a ten-cent fare. The separately advertised fifty-cent lecture trip is outside this reconstruction.
* The [June visitor report](https://www.lib.uchicago.edu/ead/pdf/century0515.pdf#page=10) describes buses in service and dime turnstiles before July. The running times, headways and vehicle distribution below are illustrative.

## How the model follows the routes

The [route controls](../../../../renderers/web/js/bus-service-1933.js) use the two terminal areas, the mapped Soldier Field lane, the backs of the exhibition buildings, the 31st Street approaches and the North Bridge deck. The guide map is schematic. The exact bends, local detours around the modelled kiosks, the route past the Electrical Group on its lake side, road widths and turnarounds are estimates. The circuits measure about 8.8 and 4.5 kilometres including the returns. Arrival and departure ease around a fourteen-second dwell. Peak speeds are 7.6 metres per second on the mainland and 5.6 on the island. At tight bends where two coaches could touch, approaching traffic yields until the opposing coach clears the bend. Waiting to board advances the service to the next available vehicle.

The [coach model](../../../../renderers/web/js/fair-buses-1933.js) reuses a single geometry in each detail setting. The view is beside the boarding opening on the right-hand bench. Floor seams, seat trim, canopy supports, paint colours and boarding signs are interpretive. The six tyres roll with distance travelled. The tractor pivots at the hitch, with the front wheels steering into the bend. Steering angles are estimated and the hitch swing is limited to about six degrees on these narrow lanes. The [five equipped stops](BUS-BOARDING.md) show dime receivers and rope lines. Collecting fares and moving turnstile arms remain outside the simulation.

![Greyhound coach on the mainland](transit-views/hound.jpg)

The guide photograph shows the near side of one auto-liner. Both hounds run toward the tractor above a sweeping band of paint. The cab has curved side glazing, and the striped canopy blends into curved end panels. The model repeats this treatment on the far side. The photograph gives no reliable color sample.

The island route follows the existing ground near the Electrical Group and Enchanted Island. The modeled cross slope is steep at two spots. A road cross section or grading plan would help establish the surface under the tires.

Run `node tools/test_fair_buses_1933.mjs` and `node tools/test_bus_service_1933.mjs`. The first checks the vehicles at their starting positions. The second samples the body against walls, stop furniture and the shoreline every half metre, checks the deck crossing, wheel motion and opposing traffic, then follows both services to all represented stops in Full and Light.

## At the wheel

The driver is a whole figure in a cap, seated on a bench in an open cab with both hands on the wheel. The wheel goes round under his hands as the tractor turns (T-4390). The guide photograph shows the cab only from outside, so its bench, dash and column and the driver’s dress are reconstructed ([L-1933-vehicle-people-4390](../../../LIBERTIES.md)).
