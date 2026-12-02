# 2035's rear building on the 21st Street corner of the east alley: the district draft refined onto K12, its range brick below and frame above (T-1938)

`stone_house_2035_prairie_rear_building` keeps its id and moves from the district draft (`prairie_draft`, T-2352)
onto the K12 coach-house kit (`k12_coach_house`). The brick block on the alley is the kit's coach house, facing the
alley on its east (`alley_side: east`) and built in mirror image (`mirror`), as 2115's is
([k12-2115-stable-1938](../k12-2115-stable-1938/README.md)): its party wall on the north lot line against 2033's garage,
its open gable to 21st Street. The range behind it, which the sheet letters 'BRICK 1ST', is the kit's wing, extended
for it (below). The draft rules' `skip` now names census row `s35-2035-rear`, so the draft builder stands no second
building in its place, and its phase is `as_standing_1904` (the `__draft_1904` master and web derivative are
retired). Liberty `L-k12-2035-rear-1938`; the draft block liberty `L-draft-prairie-20-22-east-2352` records the
retirement.

It is the fourteenth of T-1938's alley buildings to leave the draft. The final entry at 2013 Prairie was retired after the Reid House National Register nomination placed its coach house in 1910. The dated exclusion is in `data/exclusions.json`.

## What the kit gained

The kit's wing was a one-storey connecting wing, open at both ends, standing somewhere along the yard wall. Two
fields on a wing make it a building in its own right (`generators/archetypes/k12_coach_house.py`, `wing_whole`):

- `end: wall` closes the wing toward the house with an end wall (wall `wing_end`) whose outer face stands on the
  house's rear wall line, so nothing of its inside shows where the house's range is narrower than it (2035's range
  stands 0.4 m off the north lot line; this building stands on it).
- `upper: frame` (with `brick_m`) builds each of its walls in two: brick from grade to `brick_m`, painted clapboard
  above on the same 9-inch line, in K16's frame body and trim colours. An opening on the frame storey names wall
  `<wall>_upper` and takes the frame's timber sill and lintel, not stone.

Such a wing may be as wide as the building, its side walls on the building's end lines. On the party line its wall
begins at the party wall's return and stands on the return's end face, and its flat roof steps round the return, as a
lean-to there does (T-1932); the generator refuses a wing whose roof would run into the coach house's eave. The
specimen's wing (neither field) takes the old code path: `python3 generators/k12_emit.py --check` re-emits every other
K12 coach house to the same bytes and the specimen GLB is unchanged. Their manifest entries move only because the
kit's generator and data file, inputs of each, changed. `tools/check_coach_house_kit.py`: 42 variants green, and two
new self-tests break the new wing (its north wall 5 mm off the return; its frame storey left open toward the house),
each refused by `seated`.

## What the source says

Sanborn 1911, vol. 3 sheet 35 (`sanborn_1911_chicago_v3_sheet_35`), the committed copy at 0.185854 m a pixel
([crop](sanborn-1911-sheet-35-2035-rear.jpg), columns 1040-1190, rows 830-900, enlarged 4x). Two buildings joined at
the corner under one census row: on the alley a pink (brick) block lettered '2'; behind it a yellow (frame) range inside
a pink border, '2', with 'BRICK 1ST' lettered across it and the house's own rear range, the key's brick first storey and
frame above. No picture of this corner is known, so the building has no image gate.

Median darkness profiles, peaks refined by a parabola through the three highest samples.

| line | reading |
|---|---|
| alley line | column 1170.52 (rows 852-866: 1170.57; rows 875-884: 1170.47; 2033's record read 1170.73) |
| block's west wall | column 1104.66 (rows 852-884) |
| north wall | row 846.80 (columns 1110-1160), the 2033/2035 lot line; 2033's record read its south wall 846.79; fire-wall ticks on the alley line |
| south wall | row 886.91 on 21st Street (886.84 under the range) |
| block | 12.240 m deep, 7.455 m along the alley |
| range's west line | column 1058.92; 2035's record (T-3661) built its rear range's rear wall at column 1059.42, and the range is taken to that wall and 0.02 m into it: 8.428 m |
| storeys | '2' in each |
| marks | a cross on the block's alley wall, centre row 869.9, 4.29 m from the north wall; a cross on the range's north wall at column 1084.4, 4.64 m from the house's range (2033's 14.71 m deep garage stands against that wall's last 2.4 m); a segmental frame bay on the range's 21st Street side, columns 1077.5-1105, 1.4 m out past the street line (not built); a solid dot inside each building's south-east corner (not built) |

## What K12 builds

The block: mirror image, the party wall north (rising past the roof under its coping), the open gable south on 21st
Street, a 35-degree gable roof with the ridge along the alley. On the alley wall, from the party wall's inner face: a
carriage bay 3.0 m clear under the loft hatch and hoist, the mark as a stable sash with a loft sash, a man door with a
loft sash. On the gable: a stable sash, a door and a stable sash, each with a loft sash.

The range: the kit's wing, as wide as the block, 8.428 m to the house's rear range, brick to 3.2 m and clapboard to
5.6 m, a flat roof 0.17 m under the block's eave, its end wall against the house's range. On its 21st Street wall two
sash and a door in the brick storey and a sash over each in the frame storey; on its north wall the mark as a sash in
each storey. No workyard: the range fills the ground between block and house.

`python3 generators/k12_emit.py --only stone_house_2035_prairie_rear_building` builds it (158,552 bytes as built,
38,852 as its web derivative). Back yards relaid, doors, sidecars, liberties.json and source-use coverage regenerated.

## In the app

`QA_TARGET=2035 node tools/qa_k12_t1932.mjs` reads the published `/1904/` app at five stands at 1280x800 full and
390x780 light. Both viewports: 0 page errors, 0 failed requests, all three records placed (the building, its house and
2033's garage), every stand inside the detail budget (`browser-validation-after-<viewport>.json`,
`after-<viewport>-<stand>.jpg`).

| viewport | load to ready | JS heap | stand | draw calls | triangles |
|---|---|---|---|---|---|
| desktop, full | 95.1 s | 137.6 MB | 21st Street from the south east | 3,389 | 4.32 M |
| | | | 21st Street from the south west | 1,565 | 2.07 M |
| | | | alley from north | 1,623 | 2.96 M |
| | | | 2033's yard, north | 1,093 | 2.33 M |
| | | | air | 2,520 | 3.47 M |
| mobile, light | 49.9 s | 131.9 MB | 21st Street from the south east | 2,625 | 1.07 M |
| | | | 21st Street from the south west | 844 | 0.56 M |
| | | | alley from north | 1,393 | 0.86 M |
| | | | 2033's yard, north | 977 | 0.65 M |
| | | | air | 3,224 | 1.23 M |

Times are this runner's software GL, relative only.
