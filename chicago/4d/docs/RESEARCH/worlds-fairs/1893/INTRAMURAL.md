# Intramural Railroad, July 1, 1893

The electric railway ran from a loop across the North Inlet, around the state buildings and down the western edge of Jackson Park. It passed over the Transportation Annex and Terminal Station tracks, behind Machinery Hall, around the railway shops and back north past Forestry to a loop beside South Pond. The steam elevated from downtown ended separately on the Annex roof.

## Evidence

- The [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) supplies the route, return curves and several station symbols. Pixel controls in `data/traces/fairgrounds/1893/intramural.json` use the same registration as the building survey.
- [Flinn’s official guide](https://archive.org/details/officialguidetow00flin), pp. 21 and 171, gives the two ends, the fare and the location of the generating plant.
- [Barrett, *Electricity at the Columbian Exposition*](https://archive.org/details/electricityatco00barrgoog), pp. 291–298, records completion in April, trains on opening day, and the actual loops. The contemporary [Official Directory](https://archive.org/details/officialdirector00worl), pp. 204 and 495, describes the platforms over the terminal tracks and the station in the Agricultural Colonnade.
- [Higinbotham’s report](https://archive.org/details/reportofpresiden00worluoft), p. 311, corroborates a 3.11-mile double track with eleven stations and fifteen four-car trains. Barrett's operating report gives 19 minutes end to end and 42 minutes for the round trip with layovers. Flinn's shorter estimate is unsuitable for a full circuit.

Barrett describes standard gauge with 12 feet between track centres, generally 25 feet between yellow-pine bents, 15-inch steel stringers, eight-foot pine ties and a third rail inside each track. The model approximates these intervals and shares the open tie texture with the steam elevated. The repeat spacing of the ties and the rail-head section come from that renderer. The 13-foot spacing reported on some tight curves remains unresolved.

## Reconstruction and limits

The rail mesh, station chainages and **Intramural Railway** transport overlay all come from a single set of registered controls. Double track follows a shared centerline with a separate single-track return at either end. Rounded curves trim the plan corners. A circuit measures 9,871.5 m, about 1.4% shorter than the reported 6.22 miles. Side clearances, curve radii and grades remain estimates. The elevated rises above the reconstructed Transportation Annex roof and the terminal tracks. Its higher sections differ from Barrett's mean 26 feet. Posts avoid walking axes, the station approaches and other railway tracks. Some stand on paving beside the travel line.

The [eleven station pairs](intramural-stations.md) follow the railway circular and Higinbotham’s final count. They supersede an earlier reading of eight sites. The earlier 56th Street and Annex marks on the plan can also indicate entrances or transfer facilities. The model follows the circular for passenger stops and uses the plan for alignment. The date of the French Bakery opening remains uncertain. Its sign reads “INTRAMURAL”. The Administration stop uses a covered passage across the Perron and an inferred upper footbridge to connect the two platforms. Visitors can walk all 21 ground entrances. The guard rails keep visitors off the running tracks.

Four standing [four-car trains](TRAIN.md) share one detailed geometry in each detail tier. The model places them on straight, level sections with opposing running directions. Positions, finishes and fittings are illustrative. No exact July 1 timetable is implied. The model has no boarding or scheduled ride service.

## Checks

Run the following from the 4D root in both detail tiers.

- `node tools/test_intramural_1893.mjs` checks the loop joins, mileage and wheel placement of all four trains.
- `node tools/test_intramural_stations_1893.mjs` checks the stairs, guards, covered terminal crossing, Midway underpass and a terminal shed post beneath the elevated walk.
- `node tools/test_north_walk_1893.mjs` checks all eleven platform pairs, canopies, train roofs, average bent spacing, transport map and clearances under elevated structures.
- `node tools/test_court_walk_1893.mjs` checks the southern approach and island crossings.
