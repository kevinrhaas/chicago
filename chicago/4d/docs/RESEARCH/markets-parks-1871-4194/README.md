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
| M3 Catholic Cemetery (Dearborn to the lake, north of Schiller) | park record `catholic_cemetery_1871` (parks-1871-3985/build.py), structure `catholic_cemetery_1871` (graves) | polygon from (673, 2346) to (910, 2700) | Andreas vol. 2 (Clarke residence "fronting the Catholic Cemetery"); Mitchell 1870; the graves' lots and markers: Bannos, Hidden Truths (the 1845 plat; the Tribune 1872-76); Pinkerton 1878, pp. 74-85 |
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
- Hay loads, the hay scales and the skating park's ice ground are not drawn. (The COUCH lettering is drawn since 2026-12-19, from Burley's photographs; when it was cut is not known. The cemetery's crosses are drawn since 2026-12-19: see below.)

## The Catholic Cemetery's grave markers (T-4194, 2026-12-19)

The patch of graves was redrawn from what was found about the cemetery itself:

- **Lots.** The cemetery's plat of 27 December 1845 (Archdiocese archives, described by Pamela Bannos,
  *Hidden Truths*, cath_cem_main.html) lays the ground in twenty-foot square lots, in columns with
  north-south alleys five feet wide in the north-west and six feet in the south half, and ten-foot
  thoroughfares. The patch is laid in 6.1 m lots with 1.83 m alleys, two tiers of graves to a lot,
  heads to the west. It stands south of Burton Place, on ground added after the plat, so its layout
  there is carried over (reconstructed).
- **Markers.** Pinkerton (*Criminal Reminiscences and Detective Sketches*, 1878, ch. III, of 1857):
  "everywhere upon the great cenotaph or monument, or upon the most modest of graves, the cross, in
  every manner of design, somber with black paint or bright with fanciful colors, or still white in
  chiseled marble" (pp. 74-75); "the base of the monument above the grave" (p. 82); "a small
  foot-stone ... the graded mound ... the graveled walk" (p. 84); "Mounds, headstones, clumps of
  evergreens" and the fence on the west side (p. 85). Colbert and Chamberlin (p. 267) put "a cheap
  pine head-board" usually at a grave's head in the City Cemetery next door. So the patch now has
  painted wooden crosses (black, white, blue, red, bare pine), white marble crosses on stepped
  bases, headstones, foot-stones, pine head-boards, and in better-off lots a cross on a lettered
  pedestal or an obelisk. The mix and every marker's design and place are this project's
  (`L-1871-markets-parks-4194`); a new marker kind `cross` (styles wood, stone, monument) was added
  to `generators/archetypes/landmark_1871.py`.
- **Extent and removals.** The Tribune (8 December 1872, reproduced by Bannos) still calls it "some
  thirty acres" to be platted "another year"; the bodies were taken up from 1873 (Tribune, 3 August
  1873) and roughly so by 1876 (15 August 1876). Burials stopped in 1866 and families had moved some
  of their dead to Calvary since 1860 (Bannos, factors/rural/calvary.html). So in October 1871 the
  whole ground was still graves, and the patch understates it; it stays one patch because the parks
  build scatters the ground's trees outside it, and widening it means re-running that build and the
  1871 city's regeneration chain. Inside it, about one lot in six stands empty and the rest are
  fuller than before.
- **Not drawn:** Pinkerton's arbor vitae and evergreens in the family lots (no conifer in the tree
  kit), the graveled walks (the alleys are left as grass), lot railings or curbs (no source read
  describes any here), the vault at the plat's centre and the Dearborn Street gateway (both north of
  the patch, on the 1845 ground). No photograph of the Catholic Cemetery before 1873 was found;
  Andreas vol. 2 says nothing of its markers. Pinkerton's chapter is a detective's tale (Hubin lists
  the book as crime fiction): only its setting is read, and it describes 1857, not 1871.
