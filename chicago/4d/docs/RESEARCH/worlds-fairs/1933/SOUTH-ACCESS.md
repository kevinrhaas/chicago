# The two southern crossings on July 1, 1933

## The discrepancy at 31st Street

The [April Sanborn survey, image 4](https://www.loc.gov/resource/g4104cm.g017901933/?sp=4) labels East 31st Street and a separate “WALK OVER DRIVE.” Its dashed edges lead to a flight of steps between the street and ticket booths. Inspect x 3300–3570 and y 6950–7450 in the 6,342 × 7,605 scan. The street control at pixel (3380, 7440) is E 2247.60, N −5320.78 in the project frame. It lies 45.36 m north of the extrapolated modern street. Credit Library of Congress, Geography and Map Division, Sanborn Maps Collection.

An independent check makes a large historical bend at the crossing less convincing. The [July 1933 Lake Survey, chart 752](https://www.historicalcharts.noaa.gov/image.php?filename=LC00752_07_1933_LS) carries the street almost straight across the Illinois Central. On [full-resolution tile 5_8](https://www.historicalcharts.noaa.gov/preview/LC00752_07_1933_LS_files/14/5_8.jpeg), the two street edges near x 530 enclose a strip centered near row 67. The tile starts at (6399, 10239), accounting for the one-pixel overlap. Full-sheet (6929, 10306) is approximately E 2247.61, N −5373.96, about 53 m south of the April point. The chart symbol itself is roughly 19 m wide. Street centers on this sheet have several metres of reading uncertainty.

For reproduction, the local approximation below comes from a least-squares fit of all four sets of chart road pixels in [chart-picks.json](oakwood/chart-picks.json) to their registered metre coordinates in `data/traces/century_progress_1933/oakwood_context.local.geojson`. The original [registration](../../century_progress_1933_oakwood.md) controls the geographic frame. At the independent Cottage Grove marker (6704, 10300), the approximation gives (1961.51, −5363.95), within 0.03 m of that registration.

```
E =  1.27182727 x − 0.01069864 y − 6454.61979
N = −0.01064200 x − 1.27051907 y + 7793.74537
```

The approach reconciles the inland grid with the existing fair entrance using an estimated curve. Neither survey fixes that curve. Both source readings remain intact. The model follows the pedestrian side through E 2247.6, N −5325.6. At the drive, the map indicates a walk about 6 m wide. Its eastern steps project near E 2312–2320, N −5323. The reconstructed 30 steps run from E 2304.35 to 2314.35, shifted west to make a level meeting with the arrival walk and keep the public apron open. The model covers the walk across the tracks. The full vehicle terminal, parking, depot boundaries and a station building need stronger evidence.

## Oakwood Boulevard and the South Entrance

The [1933 Rand McNally inset](https://www.davidrumsey.com/luna/servlet/detail/RUMSEY~8~1~371517~90138718:Cities-service-pictorial-road-map--) and [June 1933 visitor guide](https://www.lib.uchicago.edu/ead/pdf/century0515.pdf#page=8) support visitor access via Oakwood, formerly 39th Street. The [registered chart](../../century_progress_1933_oakwood_context.md) supplies the Oakwood road axis, including the west side, E 2929.31, N −6890.42 crossing marker, and lakeside turn. Between the end of that turn and the South Entrance the model follows chart tile positions near (1067, 960), (1098, 1018), (1127, 1072), (1159, 1115), (1183, 1156) and (1203, 1184). The crossing between the last banks bridges the actual inlet in the epoch heightfield. The gate and the turning road anchor the ends. Junction curves at both ends remain estimates.

The chart incorporates inshore observations from 1932. Its July 21 correction covers aids to navigation. The [official guide, printed p. 143](https://archive.org/details/officialguideboo00centu/page/143/mode/1up) describes bridges across the railroad and places the fair's large parking area at 16th–18th streets. Commercial lots west of the tracks lack individual limits here. No new concession, parking tract or shoreline fill is inferred.

## Checks and limits

The viaduct crests rise up to 9.6 m above the model road datum to clear the reconstructed railroad and overhead hardware. Grades, intermediate piers, widths, parapets, finishes and the internal arrangement of the stair are illustrative. The walker uses the upper deck, with no separate route below the viaduct. The renderer replaces eight ground strips along these approaches, keeping the original source rows available for study.

Run `node tools/test_south_access_1933.mjs` from `chicago/4d` to check both detail tiers, rendered and walked surfaces, stair count, railway clearance, and walks and sprints in both directions. The test includes the existing ticket ranges and neighboring building footprints.
