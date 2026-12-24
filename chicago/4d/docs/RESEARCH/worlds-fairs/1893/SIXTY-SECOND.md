# From 62nd Street to the Intramural (T-4493)

## What the plans show

On the [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg)
look along Stony Island Avenue at pixels 3020–3260, 2000–2450 on the 5949 × 4338
sheet. The elevated line hugs the east side of the avenue. The entrance opposite
62nd Street leads toward the open strip north of the Service Building. Farther
north there is a short crosswalk by the greenhouses. I found no evidence there
for a second public entrance. The [Directory, pp. 170–171](https://archive.org/details/officialdirector00worl/page/170/mode/1up)
and the [president’s report, Appendix D, p. 357](https://archive.org/details/reportofpresiden00worluoft/page/357/mode/1up)
are the basis for the [gate register](EDGES.md). The 62nd Street group retains
ten turnstiles, four booths, eight windows and six exits.

## Where to walk

- **North 240** crosses between the booths at the modeled street end, passes
  through the ninth entrance lane and turns north inside the boards to join the
  Rose Garden and service walks. The old diagonal met the fence north of the
  pavilion. The bend reconciles two registrations, the street from the
  [Raymond & Whitcomb sheet](CONTEXT.md) and the grounds from Union News.
- **North 241** is a separate spur from Greenhouse walk to the inside of the
  board fence. Its standing point is 0.55 m from the inner collision face.
  There is no through route here.
- **North 324 and 325** connect the east and west stair feet to Greenhouse
  walk and the Stony Island promenade respectively. Gravel aprons extend
  under the first risers and give descending passengers room to turn.

## Registration and liberties

At image rows 2090 and 2225, the railway band includes dark strokes near
columns 3063, 3072 and 3079, then 3064, 3073 and 3081. The old long chord
put the western flight in the avenue, outside the fence. The revised line
eases east within the printed band, shifting about 4.2 m at the station.
It returns to the original control at (3077, 2410). The [registration
residual](terrain/field-notes.json) is 7.31 m RMS across the Union News
controls. It does not locate the railheads or either stair to metre accuracy.

The [station survey](intramural-stations.md) documents the evidence for a stop
here. This adjustment supersedes its chainage of 2132 m. The center is now at
2128 m, four metres farther north along the railway, so the last timber frame
stands clear of the ticket pavilion. Both [platforms](INTRAMURAL.md) remain
58 m long. The east stair now skews 0.12 m per metre of run to keep the
Greenhouse walk open. The western flight is straight. The fitted railway
control points, platform position, paths, gate lane choice, service use,
landing widths and finishes are reconstruction.

## Clearance at French Bakery

Walking the other stations exposed an existing steel windmill rising through
the French Bakery platform and a wooden tower in the path of the trains.
The [windmill survey](EDGES.md#the-lawn-south-of-the-basin) places the exhibit
on this lawn, but individual tower locations are unknown. The placement
generator now reserves the double track, both platforms and the stair ends.
It keeps all 33 towers and their designs. Only two positions change, from
(5217.65, −12336.27) to (5220.65, −12331.27) and from (5243.71, −12360.39)
to (5250.84, −12337.98), in local metres. These are reconstructed clear
spaces on the same lawn, with at least 11 m between tower centers.

## Checks

Run `node tools/test_intramural_stations_1893.mjs` to walk from the public
entrance up each stair, along its platform, down and back to grade in Full
and Light. The same check samples the rendered paving and pushes west at
the end of the service spur. Use `node tools/test_fair_routes_1893.mjs --json`
for both directions of the individual lines, `node tools/test_north_walk_1893.mjs`
for clearance and `node tools/test_fair_rail_runs_1893.mjs` for train service
and passenger movements.
