# T-4194 — 1871 markets, cemeteries, skating halls and ship yards

`build.py --write` writes the records below; `--probe` prints the ground each one stands on. The liberty
for everything here is `L-1871-markets-parks-4194` (docs/LIBERTIES.md). Pictures: `tools/markets_parks_shots_1871.mjs`.

## Built

| item | id | where (local E, N) | evidence |
|---|---|---|---|
| M1 West Market Hall (1850, bell tower, police station at its west end) | structure `west_market_hall_1871` | centre (-555.8, -250.8), mid-street in Randolph | Fulton-Randolph designation report (2015) pp. 4, 8; Palmatary 1857; Andreas vol. 2 |
| M2 the Haymarket: Randolph widened Desplaines to Halsted | street `haymarket_west_randolph_1871` (city_1871_emit.py `WIDENED_STREETS`), 13 wagons `haymarket_stand_1871_01..13` | E -520.8 to -788.9 | designation report p. 9; `randolph_width.json` (OSM, modern cross-check only) |
| M3 Couch tomb (1858) and its iron railing | structure `couch_tomb_1871`, landmarks `couch_tomb_railing_{north,south,west,east}_1871` | (549.2, 2933.2) | Chicago Park District; HMDB 10664 and Northwestern "Hidden Truths" photographs (check_required: cross-check only) |
| M3 the name COUCH on the tomb's attic block (raised letters in a sunk panel) | the tomb's `lettered` board `couch`, sheet `data/landmarks/sheets/couch_tomb_1871.json` (`tools/paint_landmark_sheets.py`, kind `carved`) | the attic's north front | Burley's Commons photographs of 2020 (`commons_burley_couch_tomb_2020`, CC BY-SA 4.0, reference only); L-1871-couch-lettering-4194 |
| M3 Catholic Cemetery (Dearborn to the lake, north of Schiller) | park record `catholic_cemetery_1871` (parks-1871-3985/build.py), structure `catholic_cemetery_1871` (graves) | polygon from (673, 2346) to (910, 2700) | Andreas vol. 2 (Clarke residence "fronting the Catholic Cemetery"); Mitchell 1870 |
| M5 Washington Skating Park hall | structure `washington_skating_park_hall_1871` | (-2007.9, -295.8), W. Randolph se. cor. Sheldon | Edwards 1871 directory |
| M6 Doolittle's dry dock | landmark `doolittle_dry_dock_1871`, ground `doolittle_dry_dock_ground_1871` | mouth (38.6, -1228.4) | Edwards 1871; Andreas vol. 2 p. 74 |
| M6 Miller Brothers' ship yard | landmark `miller_bros_ship_yard_1871`, ground `miller_bros_ship_yard_ground_1871` | about (-858.5, 1340) | Edwards 1871; Andreas vol. 2 p. 74 |

The hall stands in the street, so `tools/seat_1871_structures_off_streets.py` refuses to move it and
`tools/lay_horse_railways_1871.py` parts the Randolph Street tracks round it (`ISLANDS`).

## Noted, not built

- **1868 swans**: no swan rig in the animal kit; never drawn from boxes.
- **Wright's Grove** (Clark and Diversey): north of the scene's edge. **Ogden's Grove**: no sourced site found.
- **Wabash Avenue Rink**: burned 13 December 1867; no source read confirms it rebuilt or open in 1871.
- **Grand National Skating Park** (State and 23rd): no source read confirms it open in 1871.
- **Bates' dry dock**: only an office address found, not the dock's site.
- Hay loads, the hay scales, cemetery crosses and the skating park's ice ground are not drawn. (The COUCH lettering is drawn since 2026-12-19, from Burley's photographs; when it was cut is not known.)
