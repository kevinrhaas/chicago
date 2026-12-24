# T-4486 · Motion in Chicago on Sunday, October 8, 1871

Locomotive smoke drifted 16.39° east of the wind moving the trees. The corrected plume follows the town wind. The wheel and foot checks below cover steady travel on level ground. The hardest remaining test is a continuous, populated walk across a change of grade. DeKoven's nearest driven route runs along Jefferson, and none of the driven rounds in the test crosses the State Street bridge.

The figures describe the reconstruction. The map fixes the location of each test, and the scene supplies its weather and population rules. These counts, timings, gait cycles and vehicle movements do not identify who passed a particular address that Sunday.

## Moving camera

[The circuit](circuit.mjs) uses the production town, crowd, transport, weather, gust, sun and detail modules with [the 1871 context](../../../data/context/1871.json), [population](../../../data/humans/inside_1871.json) and [driven routes](../../../data/transport/driven/loops.json). Each of the 16 passes advances the clock eight seconds in 120 steps. The eye is 1.65 m over the road or deck. It travels 11.6 m along a centreline, with a 60° landscape camera in Full and 68° portrait in Light. Times use local mean time. The [trace](circuit.json) retains one sample per second plus the summaries for the full run.

| Centre in local east, north metres | Heading | Noon Full / Light | 17:45 Full / Light | Closest active driven round to centre |
| --- | --- | ---: | ---: | --- |
| State and Madison (838, −526) | East | 164 / 103 | 221 / 145 | Express, 10.48 m |
| Haymarket (−640, −251) | West | 32 / 19 | 43 / 29 | West Lake livery, 2.50 m |
| DeKoven (−317, −1965) | East | 46 / 23 | 69 / 34 | DeKoven milk, 53.18 m |
| State bridge (826.11, 68.55) | North | 97 / 57 | 142 / 83 | Court House milk, 325.06 m |

Counts are the initial outdoor candidates returned within 90 m. They include lanes outside the view and do not establish how many people a renderer displays. The trace also records entries, departures and lanes with a point inside the camera frustum. The bridge case includes lanes on the banks. A separate outward and return traversal of the crowd texture boundary produced one change each way, at the 114 and 106 m samples in Full, 74 and 66 m in Light. The intermediate samples retain their previous level. The horse changed from near to mid at the 23 m sample, from mid to far at 56 m, back to mid at 51 m and near at 18 m. Loading delays and visible pops still need inspection under normal streaming.

## Contact and movement

* [Skinned vertices](contact.mjs) — 90 samples per body at 30 Hz. For a walking near human mesh from the State and Madison roster, the lowest shoe vertex ranged from −0.21 to +0.76 mm after one second of settling. For the current26 walk at 1.3 m/s, the lowest of four hoof groups ranged from −0.14 to +0.10 mm. [Per-frame values](contact.json) retain left and right shoes and individual hooves. This is a shared level-plane control. This first check measures vertical support. The bodies have no textures. Hitch fit and raised kerbs remain outside the test.
* [Location controls](contact.json) use those bodies on each of the 16 mapped routes. For this check the human follows the camera line, the horse travels parallel 2 m to the side and both stand at the sampled ground height. The shoes and hooves were sampled every 0.2 s from 1 to 3 s. The person travelled 2.75 m between the first and last samples. The maximum absolute distance from the surface was 0.74 mm at the shoes and 0.15 mm at the hooves. These are synthetic placements to test coordinate transforms and support at all four sites, including the 3.27 m bridge deck. The near meshes are held constant across tiers and times. The test does not put a horse or walker there in the published scene.
* The horizontal test starts with the lowest vertex of each foot within 2 mm of the plane. It measures travel of that same vertex 1/15 s later if it is still within 2 mm. Across 478 shoe intervals the largest shift was 3.57 mm and the median in each run was at most 0.07 mm. Of 510 hoof intervals, 475 began and ended inside the [walk’s stance phase](../../../tools/horse_walk_v2.mjs). The largest displacement during stance was 1.60 mm. The other 35 intervals reached 43.89 mm. A foot close to the floor can be swinging. Inspect touchdown and lift in a moving team before attributing those larger shifts to sliding.
* The production route loop advanced each wagon 10.4 m. A recording assembly received its poses. For every steady steering interval we compared each wheel's angular travel times radius with its own path, correcting for inner and outer tracks and the front axle on bends. All 120 intervals in each pass were measured, including straight travel at Haymarket and on Jefferson and curved travel at State and on the remote Court House control. The maximum discrepancy was below 0.01 mm. The bridge camera samples its mapped deck height. The vehicle control for that pass is remote and supplies no evidence of deck contact.
* Noon sun at altitude 42.11°, bearing 184.16° gives a 1 m upright a shadow ending 0.08 m east and 1.10 m north on level ground. At 17:45 the sun is 3.54° below the horizon, so no direct solar shadow is expected. This checks direction and projection. Contact shadows, lamp shadows and cascaded shadow stability still need a viewer check.
* Both passes use 12 m/s from 225°. The gust clock advanced at each step. East and north point northeast downwind, with negative Z for north in the shader. World and scene gust samples agreed at every camera position. Gust factors ranged from 0.426 to 0.930 across the circuit. The [WebGL fixture](surface.mjs) also drives the flag renderer on a test mast. Its cloth heading agrees with the downwind vector in all 16 runs and its wave uniform advances 19.2 units in eight seconds. Simultaneous motion of flags, foliage, clothes and smoke needs a populated scene.

## Train smoke

A stationary locomotive isolates the ambient drift from the engine's own speed. [The train renderer](../../../renderers/web/js/trains-1871.js) gave each puff a fixed drift of 1.1 m/s east and 0.6 m/s north. That is a bearing of 61.39°. The wind on October 8 blows toward 45° in the scene. The revision takes direction from [the town wind](../../../renderers/web/js/wind-gust.js), which also drives the plants. The plume still travels horizontally at 1.253 m/s. That speed is an artistic choice for the visible column. It is independent of the weather's 12 m/s reading. The code keeps the initial exhaust velocity, drag, rise and fading.

[Full desktop comparison](plume-full.jpg) · [Light phone comparison](plume-light.jpg) · [Track a puff on the mounted layer](plume.mjs) · [Measurements](plume.json)

The pictures look northeast along the wind. On the left the old plume veers to the right. On the right the new column travels away from the viewer over the stack. Each pair shows the same engine after 22 updates of 0.2 s. Each run produced ten puffs. The camera, lighting and ground stay fixed. The test isolates the engine from city scenery and other traffic. The comparisons use a 600 × 370 desktop frame and a 290 × 525 portrait frame, each side.

The test holds the eye beside the Chicago and North Western train one minute before its 16:00 departure. It isolates trip `cnw-out-155` in the October 8 timetable. No extra train is added to the scene. At 15:59 in Full and Light, the first two seconds now carry the plume 1.772 m east and 1.772 m north. Previously it moved 2.200 m east and 1.200 m north. A separate control turns the wind toward due east while paused. The old smoke stays at the same position and, on resuming, moves 1.253 m east in one second. This checks that a change in weather never shifts a trail retroactively. Coordinates in the trace are east, north and height in metres.

## Texture shimmer

The [original software control](detail.py) tested the two photographic overlays on flat grey strips. [Its noon figures](detail.json) made the board grain a priority. The [WebGL comparison](surface.mjs) uses the street and bridge meshes, the [production street materials](../../../renderers/web/js/street-surfaces-1871.js) and the viewer’s depth offset on the bridge planks. The board photograph is active in both tiers at 55% strength. A ray checks that each target lands on the mapped surface.

The camera samples 32 × 32 pixels centred four fifths down the frame at native scale. Full uses a 1280 × 720 reference frame and Light uses 390 × 844. The sun direction, gust and flag clocks advance with the walk. The test fixes the sky intensity for each time of day and switches direct light off after sunset. The stationary view at the midpoint was sampled at 0, 4 and 8 seconds. At least 95% of the fixed samples were unchanged on every pass. The largest drift in any colour channel was one step out of 255.

The table gives the 95th percentile of absolute differences in 8-bit steps, Full / Light. Each pass has two measurements.

* **Tracked** follows individual points 3.8, 4.6 and 5.4 m ahead at the start, middle and end of each walk. A small shift of the sensor crop holds each point at a pixel centre as the eye advances. A ray verifies its position to 0.1 mm. The value is the largest channel difference per adjacent pair, with 48 pairs per pass.
* **Reprojected** uses all 120 moving intervals. It compares green against the previous frame, interpolating four pixels at the projected location on the floor. These values include interpolation error and view-dependent highlights. A large value can occur without visible flicker.

| Site | Noon tracked | Noon reprojected | Dusk tracked | Dusk reprojected |
| --- | ---: | ---: | ---: | ---: |
| State and Madison | 3 / 2 | 8.076 / 8.267 | 1 / 1 | 2.119 / 2.286 |
| Haymarket | 6 / 9 | 14.733 / 12.841 | 1 / 1 | 3.645 / 3.168 |
| DeKoven | 4 / 4 | 4.543 / 5.562 | 3 / 3 | 2.306 / 2.816 |
| State bridge | 4 / 12 | 9.009 / 12.15 | 2 / 3 | 2.61 / 3.102 |

At the bridge, the top of each timber stringer overlaps the plank surface at 3.27 m. A second walk follows each side along the bridge axis, 10.30 m off centre. At 19 poses per side, the renderer compares a 12 × 28 pixel strip above the overlap with the same view after hiding the timber. All 51,072 pixel pairs matched in every RGB channel. These samples give no evidence of a beam showing through the planks. At noon the bridge had the largest tracked differences in Light, with a 95th percentile of 12 and a peak of 14 out of 255. Haymarket had the largest tracked differences in Full. The wider reprojected sample showed more variation at Haymarket in both tiers. The comparison leaves the production plank shader unchanged.

The [record](surface.json) includes the sample counts and maxima. The Chromium SwiftShader run isolates the ground. Crowds, cast shadows, distant detail, streaming and a physical phone display still need a populated viewer check. The portrait comparison uses the Light profile in Chromium.

## Reproduce

From `chicago/4d` with Node 24, Python 3, NumPy, Pillow, the project browser dependencies and Chromium installed, run the following. Set `PW_EXECUTABLE` for an external Chromium. For the train comparison set `PRIOR` to the original `renderers/web/js/trains-1871.js` (SHA-256 `b0ee450d025b1065651d1a4f245cafec392cfff5942417e525772902ec732958`). The train regression also runs without a baseline argument and then records only the current build. The scripts refresh sibling evidence files. The smoke check with `--check` makes no writes. They leave the viewer, scene, camera definitions and models unchanged.

```sh
D=docs/RESEARCH/T-4486
node "$D/circuit.mjs"
node "$D/contact.mjs"
python3 "$D/detail.py"
node "$D/surface.mjs"
node "$D/plume.mjs" --check
node "$D/plume.mjs" "$PRIOR"
node "$D/plume-pair.mjs" "$PRIOR"
```
