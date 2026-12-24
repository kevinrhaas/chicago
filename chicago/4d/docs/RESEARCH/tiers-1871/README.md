# Full and Light from the same camera, 8 October 1871

T-4488 compares the area covered by each model, including the holes through it.
The check loads the published web files through Three’s GLTFLoader and Meshopt decoder.
It uses the city's own bridge tender house nearest the Clark approach. Each building is
framed from 1.65 m above the low point, looking towards its centre. The camera stays
fixed for Full, Light and Full again. A new browser context with HTTP caching disabled
repeats the sequence. Both cold loads gave the same counts for all six sites. Returning
to Full restored every covered pixel in both viewports.

| Site | Changed pixels at 390 × 780 | Changed pixels at 1280 × 800 |
| --- | ---: | ---: |
| Wright’s Stable | 1 | 4 |
| North Presbyterian | 0 | 0 |
| St. Paul’s Universalist | 0 | 0 |
| Field and Leiter on State | 0 | 1 |
| Great Central Depot | 0 | 1 |
| Clark bridge tender house | 0 | 0 |

For each building, merging the vertical intervals of the triangles in each web file
also found no empty horizontal band. This can detect a floating spire where the gap
crosses the entire building. A support hidden behind another surface needs the separate
close views. The bridge test covers its tender house alone. Both viewports draw the
same geometry with a normal material to separate coverage from exposure, textures and
atmosphere. These checks use independent asset loads and fixed cameras. They cannot
establish the timing of streaming or transient changes during a walk.

The [earlier observations](before.json) on d8f8a580ae precede the new opening at Great Central.
The [repeat](observations.json) uses the compressed web models and sidecars at 7ea38f2e5a,
including the small arch. The browser loaded them with the published bridge and viewer
modules from a45c420c17. Great Central's shared coverage fell from 22,077 to 22,056
pixels in portrait and from 220,326 to 220,094 in landscape. The counts of pixels that
change when switching detail stayed the same at every site.

After publishing, run this from chicago/4d with Playwright and Chromium installed.

```sh
node docs/RESEARCH/tiers-1871/compare.mjs /tmp/tiers-1871
```

## Downtown phone memory

The [ten readings](downtown.json) cover a separate frozen publication of a45c420c17.
They precede the station, paving and train smoke changes. Chromium simulated a phone
at 390 × 780 and DPR 3 on a software renderer. Peak measured memory was **1,000.3 MiB**
at E1187 N−36 looking west. All ten stops exceeded T-4009's 900 MiB target. The peak
stayed below the repository's 1,060 MiB ceiling. Including the separately reported 2D
canvases gives a peak of 1,014.8 MiB. These figures do not measure a physical phone's
process memory or predict a safe operating limit.

| East (m) | North (m) | Heading | MiB |
|---:|---:|---:|---:|
| 834 | -77 | 0° | 933.8 |
| 834 | -77 | 180° | 956.4 |
| 824 | 201 | 180° | 928.5 |
| 824 | 201 | 270° | 974.1 |
| 330 | 65 | 90° | 954.4 |
| 330 | 65 | 180° | 954.6 |
| 1187 | -36 | 270° | 1000.3 |
| 1187 | -36 | 180° | 974.6 |
| -311 | -1962 | 0° | 979.8 |
| 834 | -77 | 0° | 990.2 |

The standard command timed out waiting for startup at 420 seconds. An intermediate
attempt ended after three readings when the host ran out of memory. The completed
diagnostic allowed 3,600 seconds for startup and local HTTP timeouts. The route,
frame count, accounting and budgets stayed unchanged. No collection was forced.
All ten readings used the sum of JavaScript heap, ArrayBuffers, GPU buffers and GPU
textures. The page reported zero uncaught errors and no station exceeded its texture
residency budget. The external narration index was unavailable to the local origin.
The scheduled walk used the original model files.

The standard command is below. The longer diagnostic timeouts are local to the
measurement and do not change the release gate.

```sh
node tools/measure_memory.mjs --root ../../site/4d --walk downtown-1871 --only mobile --json /tmp/downtown-1871.json
```
