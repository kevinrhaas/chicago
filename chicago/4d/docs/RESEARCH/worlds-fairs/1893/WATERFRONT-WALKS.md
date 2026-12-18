# Walking the shore and north grounds in 1893

## Repeating the survey

From `chicago/4d` run the following.

```sh
python3 tools/build_fair_context_1893.py --check
node tools/test_fair_routes_1893.mjs
node tools/test_fair_routes_1893.mjs --json > /tmp/fair-1893.jsonl
node tools/test_fair_crossings_1893.mjs
node tools/test_island_walk_1893.mjs
node tools/test_wooded_island_1893.mjs
node tools/test_pier_detail_1893.mjs
```

Each JSON line gives one detail setting. The district and one-based feature row in `data/traces/fairgrounds/1893/*-walks.json` identify each miss. The coordinates are metres east and north. A null result in either direction means the walker passed that way.

The register now has 467 lines. The original audit counted 411. Area fills, bridge spans and paths through buildings have separate tests or records. For each line the visitor starts on foot and stands still for one frame to detect displacement. The walker uses the actual heightfield, collision footprints and deck surfaces in 50 ms steps. It must reach each point to within 19 cm, stay dry, avoid flight and keep height changes within 35 cm. It repeats the walk from the other end.

## What changed

| Walks | Observation and repair |
| --- | --- |
| Electricity canal promenade and North Canal east bank | Both lines cut through the [bridge](CANAL-CROSSINGS.md) parapets. Turn behind the rail ends. |
| South Canal east landing | Round the foot of the stair before joining the crossing. |
| Implements and South Pond | Follow the restored Agriculture corner. |
| Casino south terrace | The old line crossed about 15 m of mapped water. Join the side of the [pier apron](LANDING-PIER.md) on three timber treads. Each tread is 38 cm deep and drops 14 cm from the previous one going inland. Walk along the deck instead of descending the sloping bank. |
| La Rábida inlet bank | The old line cut across about 13 m of inlet. Turn around its head. |
| Fine Arts viewpoint and Fifty-ninth Street | Go around the Illinois and Marine Café bridge rails. Preserve the shared endpoints at the bridge and Tailors court. |
| Fisheries lagoon walk, federal inlet approach, North Lagoon promenade and federal landing | Use the ends of the two Fisheries spans. The former landing path crossed both rails on the west span. |
| Island central loop and south landing path | Both ended beside the rail partway across the north Hunters’ Camp crossing. Join at its foot instead. One shrub moves 4.07 m north to clear the full width of the loop. The [island walk](island-crossings.md) continues across the span. |
| Spanish court and German oriel | Connect the two paths outside the German pavilion’s projecting walls. |
| Sweden | The former diagonal hit the eighth tread from ground level, a rise of 1.4 m. Approach the west stair head-on and finish on the upper landing. |
| Western concessions, east wing of Fine Arts, Choral Hall and Swedish restaurant | Clear the hospital wall, stop in front of the two projecting entrances and round the kiosk by the restaurant. |

These are local adjustments to the mapped walks. The paving widths, turns and stair at the Casino are reconstruction estimates. The changes leave the water mask, buildings and rail collisions in place.

## Result before the entrance survey

At T-4284, 410 of 467 routes passed in both directions. The other 57 passed after allowing up to one metre at the ends. These were one walk at the Court, 54 on the north grounds and two on the Midway.

The [entrance survey](ENTRANCE-WALKS.md) records the 57 corrections in T-4333, including the ground or stair supporting each point. All 467 now pass the complete test. The JSON output records any failure at the mapped points. The shortened retry has been removed.
