# Five walks at the Casino and exhibition buildings

The [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) locates the Casino beside the tunnel canal, Krupp opposite Leather, North Dakota at the bend by the pond, Great Britain above the inlet and the Landscape Department by 67th Street. The coordinates below locate the readings on the 5,949 × 4,338 sheet, from the upper left. The [Jackson Park registration](terrain/field-notes.json) has 7.31 m RMS error. The clearances in metres describe the reconstruction.

| Walk and feature row | Map pixel near the obstruction | Where the walk goes |
| --- | --- | --- |
| Honor 52 | 4825, 2939 | Pass south of the waiting chairs, then turn onto the three timber treads of the [landing pier](LANDING-PIER.md). |
| Honor 78 | 5105, 3257 | Cross from Leather to the southeast wall of the Krupp exhibit. The entrance court is farther west. |
| North 15 | 3198, 521 | Leave the west corner of North Dakota, No. 29. The [terrace stair](STATE-HOUSES-SIX.md) has a separate approach. |
| North 80 | 4401, 1240 | Follow the curve to the east end of the south wing of Great Britain, A. The two [porch stairs](VICTORIA-HOUSE.md) face west. |
| Midway 148 | 5168, 4037 | Start outside the south wall of the Green House in the Landscape Department, then turn east along the service strip. Public access is uncertain. |

## The booth beside the stair

[Flinn, p. 21](https://archive.org/details/officialguidetow00flin/page/21/mode/1up) places chair stations at gates and building entrances. [Higinbotham, pp. 312–313](https://archive.org/details/reportofpresiden00worluoft/page/312/mode/1up) records 22 stations. Neither establishes an exact site here. The former booth overlapped two treads, and the approach crossed both the booth and its line of chairs. Moving the entire station 1.80 m west and 3.15 m north puts it on the level upper terrace. The booth remains solid. The 9.6 × 8 m apron and the bend south of it are estimates. Both ends of the original terrace and the stair crossing remain fixed.

## The four wall approaches

The old endpoint of each line was within 5 mm of a registered wall. Following the [entrance survey](ENTRANCE-WALKS.md), the visitor now stands about 0.65 m from the same wall on the original approach axis, leaving about 0.31 m beyond the walking radius. These are exterior standing places. They imply no additional doorway. The original walk widths remain in use.

At the turns west of North Dakota and east of Great Britain, clipping the upper bank had also left about 2.8 m and 15.4 m of path without paving. The paving now follows the bank to limits of 7 m and 6.35 m from the water respectively. Those limits allow the original 4 m and 5 m widths beside the mapped bends. Neither the bank elevation nor the water mask changes.

## Repeat the checks

Run from `chicago/4d`. The four endpoints carry `start_at` or `end_at` targets so the route check measures clearance at the same wall and casts a ray onto the rendered paving. The attraction check compares the station mesh, including the parked chairs, with the walking line and the three pier treads.

```sh
python3 tools/build_fair_context_1893.py --check
node tools/test_fair_routes_1893.mjs --json
node tools/test_fair_attractions_1893.mjs
python3 tools/check_foreign_approaches_1893.py
```
