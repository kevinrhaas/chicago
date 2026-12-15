# From the South Side elevated to the fair

At the foot of the Cermak Road stairs, follow the south sidewalk east about ten metres. The **Cermak “L” → 23rd Street bridge** stop serves a free transfer for elevated passengers. At the bridge the same coach turns and returns to the station. Riders heading back paid their train fare when they reached the elevated.

## What the map actually offered

The [original Chicago Rapid Transit panel](https://www.chicago-l.org/maps/route/maps/1933map1_detail.jpg) places the fair stop at the **west end of the 23rd Street bridge**. Its return instructions identify coaches marked “FREE BUS for ‘L’ PASSENGERS”. The [map catalog](https://www.chicago-l.org/maps/route/index.html) describes a pasted revision adding State and Van Buren. Its date remains uncertain, so the July 1 model includes only the Cermak transfer. The [station history](https://www.chicago-l.org/stations/cermak.html) describes the temporary fair shuttle permits. Greyhound ran the [separate lines inside the grounds](BUS-SERVICE.md).

The [motor coach](../../../../renderers/web/js/cermak-transfer-1933.js) follows a reconstructed loop via Cermak, Michigan, 23rd and State. A small turning apron marks the bridge approach. These streets provide a clear way between the two advertised terminals. No dispatch sheet or period street-by-street itinerary has been located. The stop positions, apron, service frequency, speeds and sixteen-second dwell are estimates.

The bus type remains unknown. For scale, [Illinois Railway Museum's 1932 Twin Coach Model 40](https://www.irm.org/player/slps3529/) measures 31 feet 2 inches long and seats 40. The flat front, folding entrance, window arrangement and curved roof edge use that period comparison. The preserved bus belonged to St Louis. The simulated trim, colour, blind, folding action and paired seating layout are estimates. The readable lettering follows the transfer instructions with simplified case and punctuation.

## Streets beneath the elevated

The [street builder](../../../../tools/fair_elevated_streets_1933.py) adds 18.49 kilometres of carriageway with sidewalks across the western terrain extension. State and Wabash run from Roosevelt Road past 39th. Twenty-six cross streets pass beneath the elevated. Three additional short streets west of State stop at that avenue, leaving the rail-side blocks intact.

The source is the [July 1933 U.S. Lake Survey chart 752](../../../../data/sources/us_lake_survey_chicago_harbor_july_1933.json). Inspect NOAA full-resolution column 4 tiles [6](https://www.historicalcharts.noaa.gov/preview/LC00752_07_1933_LS_files/14/4_6.jpeg), [7](https://www.historicalcharts.noaa.gov/preview/LC00752_07_1933_LS_files/14/4_7.jpeg), [8](https://www.historicalcharts.noaa.gov/preview/LC00752_07_1933_LS_files/14/4_8.jpeg) and [9](https://www.historicalcharts.noaa.gov/preview/LC00752_07_1933_LS_files/14/4_9.jpeg). The builder records the street edge midpoints and crossing rows. The date is the month of issue. Applying this layout specifically to July 1 is an inference.

At 16th, 18th, 20th, 21st and Cermak only the western approach bearing uses measured rows from the [1904 street layer](../../../../data/context/1904.json). Rows 67, 66, 64, 62 and 60 respectively carry the older grid orientation. The July chart fixes the crossing positions. This preserves the 16th Street holdout in the [Prairie study](../../../../data/traces/century_progress_1933/prairie_reuse_inputs.json). The old State Street axis drifts east relative to the July chart, so the new State line follows chart picks throughout.

The reconstructed approaches use the existing city surface widths. They stay straight for 24 metres either side of the rail axis to meet the station stair landings. At the east seam the map and survey readings disagree by as much as 33 metres at 23rd. The joining curves spread this offset across the intervening blocks. The bends are cartographic adjustments. Several minor street names remain unverified and use a generic label.

Run `python tools/test_elevated_streets_1933.py` for street connections, mass clearance and sidewalk contact at both station stairs. Run `node tools/test_cermak_transfer_1933.mjs` to follow the full circuit in both detail modes and check body corners against pavement, buildings and tree positions.
