# T-4509 · Hydrants and a fire alarm on 8 October 1871

The [Board of Public Works, Tenth Annual Report](https://archive.org/details/annualreportboa06workgoog), pp. 79–85, names corners where hydrants were set in the year ending 31 March. The project transcribes 36 of those corners. It now places 33, up from 28. Another 43 hydrants are a reconstructed sample. See [T-4484](../paving-hardware-1871-4484/README.md) for the citywide totals.

## Reading a split walk

At five T junctions the walk along the continuous street splits nearly opposite the centre of the terminating street. Its end falls 28–233 mm outside the listed quadrant. A hydrant 2.3 m back from that end is comfortably inside. The table gives local east and north coordinates in metres. The tip error measures how far the selected end falls across the relevant axis.

| Hydrant | Board page | Listed corner | Junction E, N | Tip error | Hydrant E, N |
|---|---|---|---|---|---|
| 0049 | 80 | NE Lake and Market | 80.4, −111.2 | 85 mm west | 82.63, −102.78 |
| 0071 | 81 | NW Desplaines and Pierce | −505.6, −1193.6 | 131 mm south | −512.53, −1191.41 |
| 0072 | 84 | NW Market and Hinsdale | 69.1, 1269.9 | 224 mm south | 60.65, 1272.01 |
| 0073 | 84 | NW Market and Whiting | 65.5, 1443.3 | 233 mm south | 57.05, 1445.41 |
| 0074 | 85 | SW Sedgwick and Division | −17.8, 1895.8 | 154 mm east | −19.97, 1887.37 |
| 0075 | 85 | NE Sedgwick and Hill | −66.0, 1704.8 | 28 mm west | −63.72, 1711.71 |

The Board says “One northwest corner Desplaines and Pierce streets.” The plan has one such junction. Pierce meets South Desplaines, so the street lookup now uses the south prefix while the transcription stays unchanged.

Checking all previously plotted hydrants found one error in the opposite direction. On p. 80 the Board says “One northeast corner Lake and Market streets.” The old walk ended just east of Market but ran west. The post at E78.13 N−102.79 was 2.27 m west of Market. The adjoining walk runs east. The post keeps ID 0049.

The fallback requires a unique pair of full street names in the city, the expected division and a walk on one of those streets within the usual corner reach. Only its tip gets a 0.25 m allowance. The rounded position must put the entire 0.22 m radius in the specified quadrant. The post sits 0.40 m in from the kerb and at least 1.6 m from either end. Clearance, track and crossing checks still apply. The report establishes each corner. The location along the walk, form of the post and its survival to October are estimates.

## Station 272

[Edwards’s 1871 directory](https://archive.org/details/edwardsannualdir141871chic), “Fire Alarm and Police Telegraph”, pp. 34–35, West Division, archive text line 2544, gives “Madison street and Southwestern plank road”. This entry names an intersection. The [Mitchell 1870 street reading](../../../data/context/1871/street_names_1871.json) under `arterials.ogden_avenue` identifies “S. Western Av.” as the old Southwestern Plank Road. West Madison Street and Southwestern Avenue have one junction on the plan at E−2338.6 N−566.2.

Edwards gives no side. The box uses a clear spot on the northeast walk of West Madison at E−2318.27 N−557.70, 3.4 m beyond the walk end and 0.42 m inside the kerb. The angle of the crossing puts the walk end well east of the centreline intersection. The directory announces August changes below station 183. A revised list is needed to establish which sites were in use on 8 October.

## Remaining gaps

The plan lacks the three listed junctions of Meridian and Union, La Salle and Locust, and Rush and Whiting. The closest drawn lines are 367.6, 125.5 and 91.0 m apart respectively. None warrants moving a post to the nearest crossing. Of 171 transcribed stations, 121 are placed. Of the other 50, 24 lack a matched junction, 13 lack a named line, ten name a site without a usable corner and three have no clear kerb at the building.

## Paired views

The same camera looks at each site before and after. Full is 1280 × 800 and Light is 390 × 780. These isolated WebGL views use the scene’s emitted streets, surface materials and furniture with fixed lights and a flat ground plane. They omit buildings, crowds and vegetation. At Lake the post crosses the lamp from left to right. At Market and Whiting the existing alarm remains beside the new hydrant.

| Site | Full | Light |
|---|---|---|
| Lake and Market | [before](views/full-hydrant.0049-before.jpg) · [after](views/full-hydrant.0049-after.jpg) | [before](views/light-hydrant.0049-before.jpg) · [after](views/light-hydrant.0049-after.jpg) |
| Desplaines and Pierce | [before](views/full-hydrant.0071-before.jpg) · [after](views/full-hydrant.0071-after.jpg) | [before](views/light-hydrant.0071-before.jpg) · [after](views/light-hydrant.0071-after.jpg) |
| Market and Hinsdale | [before](views/full-hydrant.0072-before.jpg) · [after](views/full-hydrant.0072-after.jpg) | [before](views/light-hydrant.0072-before.jpg) · [after](views/light-hydrant.0072-after.jpg) |
| Market and Whiting | [before](views/full-hydrant.0073-before.jpg) · [after](views/full-hydrant.0073-after.jpg) | [before](views/light-hydrant.0073-before.jpg) · [after](views/light-hydrant.0073-after.jpg) |
| Sedgwick and Division | [before](views/full-hydrant.0074-before.jpg) · [after](views/full-hydrant.0074-after.jpg) | [before](views/light-hydrant.0074-before.jpg) · [after](views/light-hydrant.0074-after.jpg) |
| Sedgwick and Hill | [before](views/full-hydrant.0075-before.jpg) · [after](views/full-hydrant.0075-after.jpg) | [before](views/light-hydrant.0075-before.jpg) · [after](views/light-hydrant.0075-after.jpg) |
| Madison and Southwestern | [before](views/full-firebox.272-before.jpg) · [after](views/full-firebox.272-after.jpg) | [before](views/light-firebox.272-before.jpg) · [after](views/light-firebox.272-after.jpg) |

## Verification

The comparison with `4aafa0afbf` found six additions, one corrected post and 11,382 unchanged items. All 439 wire spans stayed in place. The West Madison route now includes 272. The tree file was byte-identical. The contact check found all seven bases at the walk surface. The independent register check verified all 33 placed quadrants and the three omissions.

From `chicago/4d`, set `BASELINE_4D` to the same directory at the comparison commit. The views read its `data/context/1871.json`, `data/context/1871/streets.glb` and `data/street_furniture/1871.json`.

```sh
python3 tools/lay_1871_street_furniture.py --check
python3 tools/lay_1871_street_furniture.py --self-test
review=docs/RESEARCH/paving-hardware-1871-4484
python3 "$review/check.py" "$BASELINE_4D/data/street_furniture/1871.json"
node "$review/contact.mjs"
node "$review/pairs.mjs" /tmp/4509-views "$BASELINE_4D" --corners
```
