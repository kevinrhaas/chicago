# 2115's stable on the east alley, 21st-22nd: the district draft refined onto K12, its party wall against 2109's (T-1938)

`armour_house_2115_prairie_coach_house` keeps its id and moves from the district draft (`prairie_draft`, T-2352)
onto the K12 coach-house kit (`k12_coach_house`), facing the alley on its east (`alley_side: east`) and built in
mirror image (`mirror`), as 2123's stable is ([k12-2109-2123-stables-1938](../k12-2109-2123-stables-1938/README.md)):
its party wall on the north lot line, where 2109's stable stands against it, and its open gable to the south. The kit
is unchanged. The draft rules' `skip` now names census row `s35-2115-rear`, so the draft builder stands no second
building in its place, and its phase is `as_standing_1904` (the `__draft_1904` master and web derivative are
retired). Liberty `L-k12-2115-stable-1938`; the draft block liberty `L-draft-prairie-20-22-east-2352` records the
retirement.

It is the thirteenth of T-1938's alley buildings to leave the draft. Still the draft's: 2013 (Reid, the image gate)
and 2035 (brick first storey and frame above, two and three storeys, joined at the alley corner; the kit has no
mixed-construction fitting).

## What the source says

Sanborn 1911, vol. 3 sheet 35 (`sanborn_1911_chicago_v3_sheet_35`), the committed copy at 0.185854 m a pixel
([crop](sanborn-1911-sheet-35-2115-stable.jpg), columns 1030-1200, rows 1180-1320, enlarged 4x). The building is
pink (brick), lettered GARAGE, '2' in its north-east corner. GARAGE is the 1911 sheet's word; the census reconstructs
the 1904 use as a stable and coach house, and that is what is built. No picture of this alley is known (the Armour
photograph, the house's image gate, shows the street front), so the building has no image gate.

Median darkness profiles, peaks refined by a parabola through the three highest samples. The same rule reproduces
2109's record (alley 1171.93 against 1171.94, west wall 1116.13 exactly) and 2123's (alley 1172.93; 2115's south wall
1298.98 against the 1298.92 2123's record read).

| line | reading |
|---|---|
| alley line | column 1172.91 (rows 1205-1295) |
| yard (west) wall | column 1090.10 (rows 1210-1290) |
| north wall | row 1200.74 (columns 1110-1165), where 2109's stable stands against it; 1201.17 west of 2109's (columns 1093-1114): one line, the 2109/2115 lot line |
| south wall | row 1298.98, free; the 2115/2123 lot line reads 1299.99 west of the buildings; 2123's stable 0.43 m south, the fire-wall ticks on the alley line its party wall's |
| size | 15.391 m deep, 18.258 m along the alley: the largest building on it |
| storeys | '2' |
| marks | a window mark (a cross) on the alley wall, strokes over rows 1251-1260, 10.18 m from the north wall; a second on the north wall, strokes over columns 1097-1106, 2.12 m from the yard wall, in the 5.02 m of wall clear of 2109's 10.37 m deep stable (not built: the kit's party wall takes no opening, as 2109's own north mark); a third on the line between this building and 2123's, about column 1127.6, 8.42 m back from the alley line (read as this building's, in its south gable); a small open circle inside each eastern corner and small figures inside the north and south wall lines (not read) |
| house behind | its rear range 7.66 m west (rear wall column 1048.91, rows 1205-1255) |

## What K12 builds

Mirror image, the party wall north (rising past the roof under its coping), the open gable south. On the alley wall,
from the north party wall's inner face: a man door, a carriage bay 3.0 m clear under the loft hatch and hoist, a
stable sash, the window mark as a stable sash, a second carriage bay and a stable sash, each but the first carriage
bay with a loft sash. On the south gable its mark as a stable sash with a loft sash. On the yard wall, from the gable
end: three stable sash, a door where the walk from the house meets it and a stable sash, each with a loft sash. The
workyard is the kit's: a 2.4 m brick apron and a walk 7.66 m to the house's rear range. The roof is the kit's gable,
ridge along the alley, at 30 degrees, as the 14.7 m deep stables 2031 and 2033 take, which brings its ridge about level
with 2109's 40-degree one; no dormer, no ventilator.

`python3 generators/k12_emit.py --only armour_house_2115_prairie_coach_house` builds it (192,612 bytes as built,
40,528 as its web derivative). `tools/check_coach_house_kit.py --check`: 40 variants green. Back yards relaid,
doors, sidecars, liberties.json and source-use coverage regenerated.

## In the app

`QA_TARGET=2115 node tools/qa_k12_t1932.mjs` reads the published `/1904/` app at five stands at 1280x800 full and
390x780 light. Both viewports: 0 page errors, 0 failed requests, all four records placed (the stable, its house,
2109's stable and 2123's), every stand inside the detail budget (`browser-validation-after-<viewport>.json`,
`after-<viewport>-<stand>.jpg`).

| viewport | load to ready | JS heap | stand | draw calls | triangles |
|---|---|---|---|---|---|
| desktop, full | 66.3 s | 137.6 MB | alley from north | 888 | 1.99 M |
| | | | alley wall from north east | 957 | 1.72 M |
| | | | south gable from south west | 809 | 1.27 M |
| | | | yard west | 687 | 1.38 M |
| | | | air | 2,203 | 3.03 M |
| mobile, light | 50.3 s | 132.1 MB | alley from north | 682 | 0.53 M |
| | | | alley wall from north east | 791 | 0.61 M |
| | | | south gable from south west | 441 | 0.39 M |
| | | | yard west | 381 | 0.38 M |
| | | | air | 3,247 | 1.22 M |

Times are this runner's software GL, relative only. A stand down the alley from the south, looking north from
(1475, -3684), took in the town to the north (7.74 M triangles on the desktop), over budget whatever stands on this
lot, and was replaced by the stand from the north east looking south west.
