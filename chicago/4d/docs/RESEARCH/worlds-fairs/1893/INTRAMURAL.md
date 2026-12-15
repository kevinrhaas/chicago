# Intramural Railroad, July 1, 1893

The electric railway ran from a loop across the North Inlet, around the state buildings and down the western edge of Jackson Park. It passed over the Transportation Annex and Terminal Station tracks, behind Machinery Hall, around the railway shops and back north past Forestry to a loop beside South Pond. The steam elevated from downtown ended separately on the Annex roof.

## Evidence

- The [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) supplies the route, return curves and several station symbols. Pixel controls in `data/traces/fairgrounds/1893/intramural.json` use the same registration as the building survey.
- [Flinn’s official guide](https://archive.org/details/officialguidetow00flin), pp. 21 and 171, gives the two ends, the fare and the location of the generating plant.
- [Barrett, *Electricity at the Columbian Exposition*](https://archive.org/details/electricityatco00barrgoog), pp. 291–298, records completion in April, trains on opening day, and the actual loops. The contemporary [Official Directory](https://archive.org/details/officialdirector00worl), pp. 204 and 495, describes the platforms over the terminal tracks and the station in the Agricultural Colonnade.
- [Higinbotham’s report](https://archive.org/details/reportofpresiden00worluoft), p. 311, corroborates a 3.11-mile double track with eleven stations and fifteen four-car trains. Barrett's operating report gives 19 minutes end to end and 42 minutes for the round trip with layovers. Flinn's shorter estimate is unsuitable for a full circuit.

Barrett describes standard gauge with 12 feet between track centres, generally 25 feet between yellow-pine bents, 15-inch steel stringers, eight-foot pine ties and a third rail inside each track. The model uses these intervals and shares the open tie texture with the steam elevated. The repeat spacing of the ties and the rail-head section come from that renderer. The 13-foot spacing reported on some tight curves remains unresolved.

## Reconstruction and limits

The rendered main line and both single-track returns give about 9.93 km of running track, within 1% of the reported 6.22 miles. The plan controls guide the curves. The side clearances and exact radii remain estimates. The route preserves the narrow gap by East India and circles the Indian School. The track gains extra height over the reconstructed 56th Street and Annex roofs. The exact grades and headroom differ from Barrett's mean 26 feet on the high section.

Eight sites have pairs of covered platforms. Their labels identify places in the model and make no claim to reproduce station boards.

| Site | Evidence |
| --- | --- |
| North Inlet | Inlet crossing on the plan and Barrett’s description of access from the two shores |
| Virginia and Iowa | Station marking at the bend on the eastern state avenue |
| 56th Street | Widened mark at the north gate, shared with the Public Comfort parcel. Its use as a stop is inferred. |
| 59th Street | Station marking west of the Woman’s Building |
| Transportation Annex | Connection with Jackson Park on the steam elevated, as shown in the [station photograph](https://www.chicago-l.org/stations/jackson_park.html) |
| Terminal Station | Directory description of the upper connection across the perron |
| Agricultural Colonnade | Directory description and the station marking beside the Stock Pavilion |
| Forestry | Station marking between Forestry and Anthropology |

The other three sites still need confirmation. The platforms, gated external stairs where clear of mapped walks, roof forms and colours are estimates. Four stationary sets represent the documented four 47-foot cars per train, with a motor car at the head. Individual positions, finishes, benches and running gear are illustrative. The train positions do not assert a particular July 1 timetable. The exhibit has no boarding or ride simulation.

## Checks

Run `node tools/test_north_walk_1893.mjs` in `chicago/4d`. Both detail levels check the running distance, average support spacing, station floors and shelters, car roofs and clearance of posts and stairs from mapped footpaths. The test also walks the original north route under the elevated. `node tools/test_court_walk_1893.mjs` checks the southern approach and the island crossings.
