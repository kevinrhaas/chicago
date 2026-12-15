# South Side street views, July 1, 1933

These are full-detail renders from the Chicago 4D walk. Use **Go to** in the [1933 scene](https://dev.chicago.polecat.live/4d/dev/1933/) to search for the addresses. Each historical claim below has its own source. The views show how those claims fit together in the model.

## Prairie Avenue at 1808 and 1812

Look north past the Wheeler and Keith steps toward Glessner House. In the earlier render the stone walks ended in grass. In the current view each continues to the sidewalk. Compare the [frontage study](KEITH.md) and [entrance measurements](PRAIRIE-REUSE.md).

| Earlier model | Revised model |
| --- | --- |
| [![Grass across the entrance walks](audit-views/prairie.jpg)](audit-views/prairie.jpg) | [![Stone paths joining the sidewalk](city-views/prairie.jpg)](city-views/prairie.jpg) |

Across the neighborhood, 37 other walks make the same connection. The [planting study](PARKWAYS.md) records which verges stayed open. The houses in the distance use [estimated facades](SOUTH-WALLS.md). Only the [individually reviewed exteriors](STRUCTURES.md) can claim continuity from an earlier scene.

## Western Bank Note & Engraving, 118 East Cullerton

![The high block at the corner of Indiana and Cullerton](city-views/bank.jpg)

The Chicago telephone directories put the company at **118 East Cullerton**, with the same number, CALumt-1712, in [1932, p. 1340, column 4](https://www.loc.gov/resource/gdcmassbookdig.usteledirec04773x/?sp=299) and [September 1933, p. 1184, column 2](https://www.loc.gov/resource/gdcmassbookdig.usteledirec04777x/?sp=264). The directory listings bracket the fair date. They do not establish the appearance of the facade.

![The press room and its wire-glass roof lights between the taller wings](city-views/glass.jpg)

Compare Sanborn volume 3, sheet 27 in [1911](../../../../data/sources/sanborn_1911_chicago_v3_sheet_27.json) and [corrected to June 1950](../../../../data/sources/sanborn_1950_chicago_v3_sheet_27.json). The low press room behind the five-storey block carries rows of wire-glass lights. The corrected plan dates the middle range to 1905–20 and the north wing to 1926. The four roof heights from south to north follow the map at 66, 16, 40 and 48 feet. The spacing of the lights, window divisions, entrances and brick colours are estimates.

## From East 18th Street to Cullerton

![The 1927–28 corner block at 1801–1809 Indiana](city-views/lofts.jpg)

The lofts replaced earlier houses at **1801–1809 Indiana** in 1927–28. A 1929 wing extends east to the alley. The [placement test](../../../../tools/test_care_1933.py) measures about 1.76 metres between that wing and the garage behind 1813 Indiana in the model.

![Three masonry fronts at the alley on East 18th](city-views/flats.jpg)

At **213–217 East 18th**, the two plans agree on three brick fronts. The west one extends farther back. Its later shop use cannot be dated to July. The earlier frame model at 213 is excluded.

At **1917–1921 Indiana**, the corrected plan identifies a four-storey building erected in 1930. The reconstruction follows the concrete frame, brick walls and long roof light. The repair use and elevated tank are known from the later survey. The July tenant remains open and the model omits the tank. All four sites use the stable alley and lot corner as controls because Indiana Avenue widened between surveys. See the [plans](../../../../tools/indiana_1933.py) and [street elevations](../../../../renderers/web/js/indiana-1933.js).

## Repeat the views

Local positions are metres east and north in the scene. Angles are degrees. The press-room view uses a raised camera.

| View | Local time | East | North | Heading | Pitch | Vertical field | Camera height above datum |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Prairie | 09:30 | 1398 | −3262 | 335 | 4 | 36 | 4.091 |
| Bank | 09:40 | 1275 | −3485 | 312 | 13 | 48 | 4.091 |
| Press room | 09:30 | 1290 | −3476 | 307 | −27 | 43 | 46 |
| Lofts | 15:20 | 1271 | −3200 | 141 | 8 | 39 | 4.091 |
| Flats | 15:20 | 1311 | −3198 | 168 | 7 | 42 | 4.091 |
