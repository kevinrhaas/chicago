# 2101's garage on the 21st Street corner of the east alley, 21st-22nd: the district draft refined onto K12, free at its north gable, its one-storey south end the kit's range (T-1938)

`house_2101_prairie_coach_house` keeps its id and moves from the district draft (`prairie_draft`, T-2352) onto the
K12 coach-house kit (`k12_coach_house`), facing the alley on its east (`alley_side: east`) and built in mirror image
(`mirror`), exactly as 2021's garage is ([k12-2021-garage-tin-gable-1938](../k12-2021-garage-tin-gable-1938/README.md)):
free at the north gable (`west_end: gable`), its one-storey south end the kit's range as deep as the body. The kit is
unchanged. The draft rules' `skip` now names census row `s35-2101-rear`, so the draft builder stands no second
building in its place, and its phase is `as_standing_1904` (the `__draft_1904` master and web derivative are
retired). Liberty `L-k12-2101-garage-1938`; the draft block liberty `L-draft-prairie-20-22-east-2352` records the
retirement.

It is the twelfth of T-1938's alley buildings to leave the draft. Still the draft's: 2013 (Reid, the image gate),
2035 (brick first storey and frame above, two and three storeys, joined at the alley corner) and 2115 (brick, the
largest on the alley).

## What the source says

Sanborn 1911, vol. 3 sheet 35 (`sanborn_1911_chicago_v3_sheet_35`), the committed copy at 0.185854 m a pixel
([crop](sanborn-1911-sheet-35-2101-garage.jpg), columns 1000-1200, rows 975-1135, enlarged 4x). The building is pink
(brick), lettered GARAGE, '2' in the body's north-east corner and '1' in the south end's. GARAGE is the 1911 sheet's
word; the census reconstructs the 1904 use as a stable and coach house, and that is what is built. No picture of
21st Street east of Prairie or of this alley is known, so the building has no image gate.

Median darkness profiles, peaks refined by a parabola through the three highest samples. The same rule reads the
2101/2109 lot line at 1119.04 and the shared wall at 1118.70, where 2109's record read 1119.07 and 1118.64.

| line | reading |
|---|---|
| alley line | column 1171.66 (rows 1000-1080), 1171.82 (rows 1088-1115) |
| yard (west) wall | column 1126.98 (rows 1000-1080), 1127.56 (rows 1088-1115): within a pixel, one line |
| north wall | row 994.89, on the 21st Street lot line (the line runs on west across the yard on the same row); no fire-wall sign |
| body / south end | row 1084.71, drawn dark as the outer walls are, with a break in it and a small mark lettered across it near the yard wall (not resolved) |
| south end's wall | row 1118.70, on the 2101/2109 lot line (1119.04); 2109's stable stands against it, the fire-wall ticks on the alley line at the junction being 2109's party wall's |
| size | 8.304 m deep; body 16.693 m and south end 6.317 m along the alley (23.01 m) |
| storeys | '2' (body), '1' (south end) |
| marks | a window mark (a cross) on the body's alley wall, rows 1045-1054, 10.15 m from the north wall; a solid dot in each part's south-east corner (the key's vertical steam boiler, as this project reads the sheet's dots; not built); '18'' in the alley's mouth on 21st Street (the alley's width) |
| house behind | its two-storey rear part 12.65 m west (column 1058.92, rows 1032-1078), a small frame porch drawn on its rear wall (rows 1060-1072) |

## What K12 builds

The north end is the kit's open gable (`west_end: gable`), the building's face to 21st Street: it stands on the lot
line with no fire-wall sign and nothing beyond it, and the sheet draws no mark on it, so it carries no opening. The
south end is the kit's range, as deep as the body, 6.317 m long and flat-roofed at the kit's 3.2 m, its end wall
against 2109's party wall, which rises past its roof. On the body's alley wall, from the north end: a carriage bay
3.0 m clear under the loft hatch and hoist, a man door, a stable sash, the window mark as a stable sash (centred at
10.15 m) and a second carriage bay, each but the first with a loft sash; on the range's alley wall a door and a stable
sash, and on its yard wall a door and a stable sash. On the body's yard wall, from the south gable: a stable sash, a
door where the walk from the house meets it, and three stable sash, each with a loft sash. The workyard is the kit's: a
2.4 m brick apron and a walk 12.65 m to the house's rear wall at its frame porch. The kit's gable roof at 40 degrees,
the ridge along the alley, a verge at each gable; no dormer, no ventilator.

`python3 generators/k12_emit.py --only house_2101_prairie_coach_house` builds it (188,464 bytes as built, 41,440 as its
web derivative). Back yards relaid (141 lots; 2101's drying yard moves clear of the longer building), doors, sidecars,
the built-so-far walk, liberties.json and source-use coverage regenerated.

## In the app

`QA_TARGET=2101 node tools/qa_k12_t1932.mjs` reads the published `/1904/` app at five stands (the north gable from 21st
Street, down the alley from the north, the range from the alley looking south, the yard from the west, and the air) at
1280x800 full and 390x780 light. Both viewports: 0 page errors, 0 failed requests, all three records placed (the
garage, its house and 2109's stable), every stand inside the detail budget (`browser-validation-after.json`,
`after-<viewport>-<stand>.jpg`). A stand looking north up the alley from 2109's door was tried first and dropped: its
frame takes in the town to the north (7.2 M triangles), over budget whatever stands on this lot.

| viewport | load to ready | JS heap | stand | draw calls | triangles |
|---|---|---|---|---|---|
| desktop, full | 52.4 s | 116.4 MB | street 21st north east | 1,440 | 1.99 M |
| | | | alley from north | 1,180 | 1.90 M |
| | | | range from alley north east | 1,265 | 1.75 M |
| | | | yard west | 582 | 0.82 M |
| | | | air | 2,242 | 2.68 M |
| mobile, light | 35.5 s | 116.7 MB | street 21st north east | 1,425 | 0.77 M |
| | | | alley from north | 945 | 0.61 M |
| | | | range from alley north east | 985 | 0.62 M |
| | | | yard west | 392 | 0.30 M |
| | | | air | 3,502 | 1.09 M |


Times are this runner's software GL, relative only.
