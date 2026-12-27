# Inland boats on July 1, 1893

The [transport register](../../../../../data/traces/fairgrounds/1893/water-transport.json) adds five electric launches and five gondolas to the interior waterways. Two launches lie at reconstructed passenger landings. Eight craft illustrate trips in the North Pond, East and West Lagoons, North Canal and Grand Basin. The [Landing Pier study](LANDING-PIER.md) supplies four more inland craft: the sailing boat opposite Mines, the Japanese boat and two gondolas. Its two further launches, which stood still mid-lagoon, were taken out when the register's five launches began running the circuit (T-4407). This gives fourteen craft on the interior waterways. The steamer *Christopher Columbus* serves the lake pier.

## Date and limits of the evidence

* In [Higinbotham, pp. 223–224](https://archive.org/details/reportofpresiden00worluoft/page/223/mode/2up), the executive officers of state commissions describe the existing electric launches and gondolas in a statement signed in late June. This puts both types of service before the July 1 scene date. The report records total ridership and the separation of inland, gondola and lake services on [pp. 313–314](https://archive.org/details/reportofpresiden00worluoft/page/313/mode/2up). The storage-battery boats stayed off Lake Michigan.
* [Flinn, p. 20](https://archive.org/details/officialguidetow00flin/page/20/mode/2up) describes an hour-long circuit through the lagoons, basin and North Pond. The fare was 50 cents round trip and 25 cents from Fisheries to Agriculture. The same page gives 50 cents for a gondola round trip. [Page 169](https://archive.org/details/officialguidetow00flin/page/169/mode/2up) distinguishes the 40 local boats, 20 express boats and steam launches. The scene samples the service and makes no claim about the number of boats simultaneously in use.
* [Official Views 52](https://www.gutenberg.org/files/22847/22847-h/images/052.jpg) and [67](https://www.gutenberg.org/files/22847/22847-h/images/067.jpg) guide the narrow raised ends and passenger cover of the gondolas and the long awnings over the launches. The modeled lengths of 10.8 and 14.8 m are estimates for these ten craft. Colours, rail profiles, seats and ropes are interpretations.
* Individual positions, directions of travel and July 1 departures remain unresolved. The gondolas and the other inland craft stay where they are drawn. Since T-4407 the five launches run a reconstructed circuit (below). Ripples and short wakes vary with time near the camera. Reflections use the existing water renderer.

## Two west-bank landings

At Horticulture, [Flinn, p. 81](https://archive.org/details/officialguidetow00flin/page/81/mode/2up) places the boat landing at the centre of the terrace. The axis aligns with the registered central pavilion. The approach begins just east of the north–south terrace walk and descends to the float by a railed ramp.

At the Woman’s Building, [p. 123](https://archive.org/details/officialguidetow00flin/page/123/mode/2up) describes a landing and stair serving a terrace six feet above the bay. The reconstruction uses the east entrance walk and leaves the West Lagoon quay clear. The terrace rises 1.8288 m above the water. A seven-step flight reaches the timber float. The short landward approach fits the existing terrain. The upper garden, full terrace width and further four-foot climb to the building described by Flinn remain unresolved.

Both slips have reconstructed 3 by 18 m floats, supporting piles, bollards, mooring lines and a painted fare board. The guide establishes the fare and locations at the buildings. These sources do not identify precise berth corners, sign designs or the craft present at either landing on July 1. The Palace of Fine Arts landing requires a separate reconciliation with the monumental stairs.

## The launch circuit (T-4407)

Flinn's hour-long circuit through the lagoons, basin and North Pond (p. 20) is the only route evidence. No source draws the launches' track. [tools/lay_launch_circuit_1893.py](../../../../tools/lay_launch_circuit_1893.py) lays a reconstructed loop on the scene's water mask and lagoon bed. It runs 3.8 km: from the Woman's Building landing up the West Lagoon, round the North Pond, down the East Lagoon and the North Canal, round the Grand Basin, back past the Wooded Island and through the Horticulture landing. It keeps at least 3.5 m from a bank, in at least 0.68 m of water, and goes straight through every bridge. The two gates to the lake stay shut: the report keeps the storage-battery boats off Lake Michigan.

The five launches run it at 2.2 m/s (about 5 mph), call at both landings for 30 seconds and keep 45 m apart. Where the loop passes the same water twice, in the North Pond channel and the basin, one launch goes through at a time. A visitor can board at either landing and ride with the pilot, take the wheel and steer anywhere on the inland water, then hand her back to her pilot or go ashore. Speed, dwell, spacing, helm, the visitor's control and the loop's line are reconstructions, recorded as [L-1893-launch-circuit](../../../LIBERTIES.md). At this pace the loop takes about half an hour, shorter than Flinn's hour, because the scene has two landings, not his several.

To clear a launch's awning, six of the island bridges rise more than their earlier estimates: Illinois, the Marine Café and Fisheries spans to 2.6 m over the water, the Ho-o-den bridge to 2.7 m, and the Rose Garden and Camp North spans to 1.9 m. No source gives these rises. The gondola once drawn in the North Pond channel now lies inside the pond.

## The gondola trips (T-4407)

Flinn gives 50 cents for a gondola round trip (p. 20) and nothing about where the gondolas went. [tools/lay_gondola_loops_1893.py](../../../../tools/lay_gondola_loops_1893.py) gives each of the five lagoon gondolas a reconstructed round trip of about 360 m. Each trip starts at a plank stage on a low bank near where the pier study drew her, goes out about 150 m along the water and comes back. The trips keep at least 7.5 m off the launches' loop, 16 m off every bridge and 8 m off each other, so a gondola never passes under a bridge. At her stage she lies alongside the bank, parallel to it, with all of her hull afloat.

The gondolas row at 1.1 m/s (about 2.5 mph) and wait 25 seconds at their stages, so each comes round about ten times an hour. A visitor can step aboard from the stage and ride the round trip with the gondolier, take the oar and row anywhere on the inland water, then hand her back to the gondolier or go ashore. The stages, the trips, the pace and the rowing are all reconstructed.

## The lake craft (T-4407)

The whaleback *Christopher Columbus* carried fairgoers between the city and the Landing Pier, where plate 82 of Official Views shows her alongside. The city is far outside the scene, so [lake-craft-1893.js](../../../../renderers/web/js/lake-craft-1893.js) gives her a reconstructed loop of about 2.4 km on the open lake. She leaves her berth bow to the shore, sheers away to starboard on a turn eased in gently enough that her stern clears the pier, runs north up the lake, swings round to the east and comes back in alongside from the pier head. At 4.5 m/s (about 10 mph) and 90 seconds alongside, she comes round about five times an hour. Her berth stands 2 m further off the pier than the study drew it.

Plate 70 shows the Viking at anchor off the paved shore. Here she lies beside a plank landing stage about 30 m nearer the shore, and her crew row her round a loop of about 770 m east into the lake and back, at 1.8 m/s with a minute at the stage.

A visitor boards the Columbus from the pier deck beside her, or the Viking from her stage, and rides the loop with the captain or the crew. Either can be steered from the wheelhouse or the steering oar and handed back. Both keep to the open lake: off the pier, out of the lagoons' inlets and inside the map. The loops, the pace, the berths and the stage are reconstructed (L-1893-lake-craft).

The Columbus's visitor walks aboard. Four gangways a side (Scientific American, May 13, 1893) run out to four pier shelters while she lies alongside, and are drawn in before she leaves. The visitor goes up the one nearest her stern, passes the saloon and comes out on the upper promenade, which plate 82 shows crowded with passengers and carrying the pilot house at its forward end. Both promenades can be walked, with the stern stairs between them. At the pilot house the visitor can take the wheel from the captain, who steps aside, and hand it back. The gangways' places, the stairs' line, the wheel's stand, the captain and the 32 passengers on deck are reconstructed (L-1893-columbus-decks-4407). The way through the saloon is passed in a fade, because its inside is not drawn.

## Checks

Run from the 4D directory.

```sh
python3 tools/build_fair_context_1893.py --check
node tools/test_water_transport_1893.mjs
node tools/test_fair_crossings_1893.mjs
python3 tools/lay_launch_circuit_1893.py --check
node tools/test_launch_circuit_1893.mjs
python3 tools/lay_gondola_loops_1893.py --check
node tools/test_gondolas_1893.mjs
node tools/test_lake_craft_1893.mjs
```

The compiler checks the hull, wake and float outlines against the water mask, the other registered berths and the basin monuments. The water transport test loads the full scene at both detail settings. It encloses each rendered hull, wake and boarding platform in a circle with 25 cm of extra room for motion. Each of the ten circles must clear every other boat by at least 5 m and stay at least 5 m outside the twelve bridge widths. These conservative checks use the bridge axes from the scene and the world positions of the seven vessels in the pier study.

At each landing the walker starts on dry ground. It descends onto the float and returns along the centre line and two paths offset 62 cm to either side. Downward rays check the walkable surfaces, cabin floors and shelter heights. The test also compares near and distant ripple updates. To test a separately compiled context, pass its filename to the water transport test.

The launch test checks the awning under every bridge on the loop, runs two and a half hours of service (every launch afloat, apart, lapping and calling at both landings), rides from Horticulture to the Woman's Building, drives a launch, finds the lake gates and floats barred, and sees her back on the circuit after a hand-back and after the visitor walks away.

The gondola test checks that no trip crosses a bridge and runs an hour of service with the launches: every gondola stays afloat under her whole outline, keeps clear of every other moving hull and comes round to her stage. It rides one round trip from the North Pond stage, rows a gondola, hands her back and sees her rejoin her trip, and finds Row the gondola offered from the stage.

The lake craft test poses each hull every metre along her loop and through an hour of service: every point of her outline must have her draft and 20 cm more under it, lie off the pier deck and inside the map, and her line never enters an inlet. It rides each loop from the pier or the stage, steers each, hands her back and sees her on her trip and offering her helm at her berth again.
