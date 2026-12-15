# Great Landing Pier, July 1, 1893

Choose **Great Landing Pier** in Go to. The approach starts on land beside
the Casino. The opening in the shore rail leads to the north side of the
fixed deck. Walk past the steamer, round the far end of the covered sidewalk,
and return on the other side. The pier and ship have separate inspection cards.

## Placement and dimensions

The [Union News map](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg)
locates the inner return beside the Casino. Its centre at pixel (5042, 2819)
on the 5949 × 4338 image projects to about E 5378.1, N −11875.2 with the
fairground registration. The model runs parallel to the Casino at bearing
66.6°, with that centre 63.7 m from the inshore end. This leaves space to
enter from the promenade at the south end of the Peristyle.

The map labels a 250 × 2,500 ft pier but cuts off the lake end. The
[Official Directory, p. 202](https://archive.org/details/officialdirector00worl/page/202/mode/1up)
describes the Park Haven pier as 250 × 2,300 ft, with a return at each end.
We use its dimensions, 76.20 × 701.04 m, and the map for the inshore location.
[Official Views, plate 83](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_83)
shows the near return from the Casino. It guides the shape of the curve,
the parallel covered runs, the benches, and the placement of the lamps and
landing shelters along the edges. The loop radii, flare lengths, deck height,
spacing of piles, planking, lamps and shelters, and colours are estimates.

## Was the sidewalk running?

[Flinn, pp. 166, 171–172](https://archive.org/details/officialguidetow00flin/page/171/mode/2up)
describes the nickel admission and the 3 and 6 mph platforms. The later
[Report of the President, pp. 313–314](https://archive.org/details/reportofpresiden00worluoft/page/313/mode/1up)
records construction delays and says the sidewalk “was not operated until
July”. It gives a total of 997,785 riders but no opening day. The model
shows the photographed structure with the slower outer platform and rows of
seats on the inner one. Its state of completion on July 1 is uncertain.
There is no ride animation or boarding. Only the fixed deck carries the walker.

## Steamer berth

[Official Views, plate 82](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_82)
shows the *Christopher Columbus* alongside, the rounded hull, open deck
edges, enclosed saloons, one funnel, masts and the shore ticket facilities.
The [Chicago Tribune, December 4, 1892](https://chicagology.com/columbiaexpo/fair080/)
gives 362 ft overall and a 42 ft beam at launch. The
[biography of Captain J. McArthur, pp. 990–991](https://archive.org/details/historyofgreatla02mansuoft/page/991/mode/1up)
dates his departure with the new whaleback to May 1893 and describes its
exposition service. The [president's report, p. 309](https://archive.org/details/reportofpresiden00worluoft/page/309/mode/1up)
confirms the fair traffic. An exact July 1 itinerary remains unverified.

One moored vessel illustrates that service. The berth on the north flank,
trim, superstructure heights, window and lifeboat counts, lettering and
mooring arrangement are interpretive. No wake is drawn for the berthed ship.

## Walk and geometry checks

Run `node tools/test_landing_pier_1893.mjs` from `4d`. Both detail levels
exercise the walker over a 1.5 km circuit, probe the planks, return roofs
and rail collisions, and check the ship dimensions at the waterline.
Overhead picks verify that the two cards retain their own sources.
`node tools/test_court_walk_1893.mjs` covers the adjacent Court approach.
