# Woodlawn Park south of the Midway

The numbers below count the original Blue Book street-list matches. The [1892 directory review](WOODLAWN-ADDRESSES.md) supplies additional address evidence for some blank locators. The [rear buildings](REAR-LOTS.md) have their own survey.

At the [Vendome Club Hotel](VENDOME.md), follow Oglesby south from 62nd. Frame dwellings at 6212 and 6214 stand just behind the hotel. The east side is open for much of the block, then eight closely spaced entrances line the approach to 63rd. Farther south, the long gaps around 6437 and 6457 contrast with the closely spaced houses on Sheridan one avenue west.

## Which addresses belong to the period?

[south_lots.csv](south_lots.csv) gives 211 measured frontages. The six earlier readings at 6403–17 Oglesby remain in the [original survey](NEIGHBORHOOD.md) and are excluded from the counts here. The 1893 Chicago Directory Company's *Chicago Blue Book* independently supports 86 street numbers. The other 125 rows have a blank `locator`. Their numbers are references to the 1895 plan only. Use those lots as approximate background buildings without a July address.

| Avenue | Reviewed sides | Frontages | 1893 address matches | Woodlawn Park register |
| --- | --- | ---: | ---: | --- |
| Sheridan | West 60th–66th, east 61st–66th | 94 | 43 | [pp. 786–787](https://archive.org/details/chicagobluebooko1893chic/page/786/mode/2up) |
| Oglesby | Both 60th–66th | 92 | 39 | [pp. 785–786](https://archive.org/details/chicagobluebooko1893chic/page/785/mode/2up) |
| Madison | Both 61st–63rd | 25 | 4 | [p. 785](https://archive.org/details/chicagobluebooko1893chic/page/785/mode/1up) |

Read the [1893 OCR text](https://archive.org/download/chicagobluebooko1893chic/chicagobluebooko1893chic_djvu.txt) with one-based line numbers including blanks. Find the street heading at line 146125, 146225 or 146335, respectively for Madison, Oglesby and Sheridan. Match the number within that section and check the odd or even side. The locator cites one line per matching number. No names or occupancy dates enter the model.

The register lists selected households. A skipped number cannot establish vacancy. Even a listed address cannot identify the exact July 1 building or demonstrate that the mapped structure was already complete. At the east-side dwelling just north of 6463 Oglesby, sheet 44 prints **6357**. The block sequence, the preceding 6437 and the two directory lines for 6457 on p. 786 support reading this as **6457**. The correction is an inference.

## Reproducing the measurements

Use Sanborn-Perris, *Chicago*, 1895, volume 16, Library of Congress. The survey labels Sheridan as Kimbark (Sheridan) and Oglesby as Monroe (Oglesby). Follow the parenthetical names to the 1893 register. The following pixel coordinates are approximate, measured from the upper left of the 3,447 × 5,200 scans. Scale the 4,500-pixel-high sheet 43 to those dimensions first. Use 186 pixels for 50 feet, or 15.24 metres, from the scale on sheet 44.

| Sheet | Avenue axes | Cross-street axes | Readings |
| --- | --- | --- | ---: |
| [21](https://tile.loc.gov/image-services/iiif/service:gmd:gmd410m:g4104m:g4104cm:g01790189516:01790_16_1895-0021/full/,5200/0/default.jpg) | Sheridan y 3428, Oglesby y 1776 | 61st x 2970 | 24 |
| [30](https://tile.loc.gov/image-services/iiif/service:gmd:gmd410m:g4104m:g4104cm:g01790189516:01790_16_1895-0030/full/,5200/0/default.jpg) | Sheridan x 1728–1732, Oglesby x 3318 | 62nd y 2604 | 51 |
| [31](https://tile.loc.gov/image-services/iiif/service:gmd:gmd410m:g4104m:g4104cm:g01790189516:01790_16_1895-0031/full/,5200/0/default.jpg) | Oglesby x 144, Madison x 1814–1820 | 62nd y 2590–2592 | 45 |
| [43](https://tile.loc.gov/image-services/iiif/service:gmd:gmd410m:g4104m:g4104cm:g01790189516:01790_16_1895-0043/full/,4500/0/default.jpg) | Sheridan x 3090–3092 | 63rd y 128, 64th y 2608 | 16 |
| [44](https://tile.loc.gov/image-services/iiif/service:gmd:gmd410m:g4104m:g4104cm:g01790189516:01790_16_1895-0044/full/,5200/0/default.jpg) | Sheridan x 190–198, Oglesby x 1757–1764 | 63rd y 118, 64th y 2577 | 39 |
| [57](https://tile.loc.gov/image-services/iiif/service:gmd:gmd410m:g4104m:g4104cm:g01790189516:01790_16_1895-0057/full/,5200/0/default.jpg) | Sheridan x 3130 | 66th y 2614 | 11 |
| [58](https://tile.loc.gov/image-services/iiif/service:gmd:gmd410m:g4104m:g4104cm:g01790189516:01790_16_1895-0058/full/,5200/0/default.jpg) | Sheridan x 320, Oglesby x 1918 | 66th y 2632 | 25 |

Measure each principal building as a rectangle including porches and projections. Width runs along the avenue. Depth runs across it. Read individual party walls where possible. For repeated units, divide the frontage evenly between the printed numbers and deduct about 0.16 m per unit for model separation. Some shared flats have a single envelope for a pair or range of numbers. Omit detached sheds. Round to 0.1 m.

The difference between the cross-street axis and the building centre gives `along_m`, positive north. The absolute distance from the avenue centreline gives `offset_m`. Sheet 21 is rotated, with south to the right. For example, 6033 Oglesby spans approximately x 1786–1896, y 1376–1572. Its centre is 92.5 m north of 61st and 24.7 m east of Oglesby. Its width and depth are 9.0 and 16.1 m. The [placement code](../../../../tools/woodlawn_lots_1893.py) transfers each reading to the avenue's junction on the [April 1893 plan](NEIGHBORHOOD.md). The plan fit can differ by several metres from the later atlas. At 6501 Oglesby the centre is shifted 1.6 m south to clear the projected 65th Street crossing.

## Form and omissions

Yellow supports frame construction and pink masonry. Read D as a dwelling and F as flats. Storeys count full floors above the basement. The attic profile at 6553 Sheridan represents the two-and-a-half-storey masonry dwelling. Frame projections, party walls and the simpler cottages use the [neighborhood models](NEIGHBOR-DETAIL.md). These profiles approximate the mapped materials and scale. Porches, roof pitch, bay shapes, colors and individual elevations remain estimates.

Open stretches in the model include vacant parcels, unresolved sites and corners facing another street. Several omissions matter when comparing with the 1895 survey.

- At 6331 Oglesby the 1893 street list and alphabetical entries at lines 90308 and 124571 support a residential address. They do not establish the Colonial Family Hotel drawn across 6325–33 on sheet 44. Leave its footprint open pending a dated hotel reference.
- At 6527 Sheridan the directory gives an address. Sheet 58 marks the 6527–29 flats under construction two years later. Omit those flats. At 6241 Sheridan the 1895 sheet shows both a dwelling and a repair shop. Only the residential frontage is represented.
- Leave out the Oglesby Hotel on sheet 21, the suburban hotel at 6107–09 Madison on sheet 31 and the two churches on sheet 43 pending checks of their July condition. Keep the separately documented Vendome.
- Sheet 58 continues the blocks across the projected 65th Street line between Sheridan and Oglesby. Several envelopes near the sheet break, including 6463 Oglesby, need further work on the 1893 street alignment. A listed address alone cannot settle the crossing.
