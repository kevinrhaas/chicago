# Hyde Park between 57th Street and the Midway

The numbers below count the original Blue Book street-list matches. The [1892 directory review](WOODLAWN-ADDRESSES.md) supplies additional address evidence for some blank locators. The [rear buildings](REAR-LOTS.md) have their own survey.

On Madison Avenue walk south from 57th past the paired masonry dwellings at 5727–49. Beyond 58th the east side changes to mostly frame houses with gaps between them. Compare the open lots on Woodlawn Avenue with the close spacing on Monroe. These differences follow individual block readings from the 1895 Sanborn survey. The evidence for July 1, 1893 varies even between adjoining doors.

## What the records establish

[north_lots.csv](north_lots.csv) contains 142 residential frontages, including separately numbered entrances to shared buildings. Of these, 76 street numbers also appear in the 1893 *Chicago Blue Book*. The remaining 66 rows have a blank `locator`. Their numbers identify sites in the later atlas and remain hidden in the 1893 labels unless independently matched in the directory. Even a matching number establishes only an address in the register. It cannot date the mapped building, prove that the occupants stayed through July or confirm that the envelope was unchanged.

| Avenue, both sides from 57th to 59th | Sanborn sheets | Frontages | 1893 address matches | Blue Book street list |
| --- | --- | ---: | ---: | --- |
| Woodlawn | 7 | 4 | 0 | [Woodlawn Avenue](https://archive.org/details/chicagobluebooko1893chic/page/208/mode/2up) |
| Kimbark | 7, 8 | 19 | 3 | [p. 136](https://archive.org/details/chicagobluebooko1893chic/page/136/mode/1up) |
| Monroe | 8 | 34 | 10 | [p. 162](https://archive.org/details/chicagobluebooko1893chic/page/162/mode/1up) |
| Madison | 8, 9 | 49 | 36 | [pp. 147–148](https://archive.org/details/chicagobluebooko1893chic/page/147/mode/2up) |
| Washington | 9 | 36 | 27 | [pp. 206–207](https://archive.org/details/chicagobluebooko1893chic/page/206/mode/2up) |

The [1893 register](https://archive.org/download/chicagobluebooko1893chic/chicagobluebooko1893chic_djvu.txt) lists selected households. Its omissions cannot establish vacancy. The CSV records one matching line per address, counting from 1 with blank lines included. Match the number within the printed street heading. The alphabetical index sometimes disagrees with the street list. For example, lines 118625 and 97242 suggest 5756 Monroe and 5732 Washington respectively. The street list gives 5752 Monroe and 5752 Washington for those entries. Use the street list for consistency and leave the other two unconfirmed. No resident is assigned in the scene.

## Map readings

The Library of Congress scans of Sanborn's *Chicago*, 1895, volume 16, are north up. The following controls use 1,989 × 3,000 images, in pixels from the upper left. The engraved scale is 50 feet per inch. The centerlines are approximations from the street boundaries and dashed axes.

| Sheet | Avenue axis x | 57th y | 59th y | Pixels per 15.24 m |
| --- | --- | ---: | ---: | ---: |
| [7](https://tile.loc.gov/image-services/iiif/service:gmd:gmd410m:g4104m:g4104cm:g01790189516:01790_16_1895-0007/full/,3000/0/default.jpg) | Woodlawn 975, Kimbark 1907 | 105 | 2930 | 107 |
| [8](https://tile.loc.gov/image-services/iiif/service:gmd:gmd410m:g4104m:g4104cm:g01790189516:01790_16_1895-0008/full/,3000/0/default.jpg) | Kimbark 98, Monroe 1017, Madison 1945 | 95 | 2933 | 107 |
| [9](https://tile.loc.gov/image-services/iiif/service:gmd:gmd410m:g4104m:g4104cm:g01790189516:01790_16_1895-0009/full/,3000/0/default.jpg) | Madison 230, Washington 1010 | 67 | 2925 | 105.5 |

Read the principal building including visible projections and porches as a rectangle. Divide attached runs at their party walls or, where the partition is unclear, at approximate entrance intervals. Omit detached sheds. Width follows the avenue, depth crosses it. Allow 0.16 m off the frontage width for separation between models and round the result to 0.1 m. The perpendicular distance between the avenue axis and the center of the rectangle gives `offset_m`. The side identifies the parcel’s position relative to the avenue. A house on the east side faces west.

On sheets 7 and 8, subtract the center row of the rectangle from the 57th Street axis for the 5700 block or the 59th Street axis for the 5800 block. Scale the result to metres for `along_m`, positive north. For example, 5729 Kimbark occupies roughly x 186–278, y 774–832 on sheet 8. Its center lies 100.8 m south of 57th and 19.1 m east of Kimbark. The model envelope is 8.1 × 13.1 m.

On sheet 9, applying the scale bar unchanged puts 5763 Madison in the reconstructed 58th Street crossing. The centerlines on the [1893 plan](NEIGHBORHOOD.md) and the later atlas differ by several metres. Fit the north–south dimensions of these two blocks to the available frontages, retaining the scale bar for depth and perpendicular offsets.

* In the 5700 block, y 67 maps to 57th and y 1500 to 196.5 m south of it. Scale frontage widths by 196.5 / 1433 m per pixel.
* In the 5800 block, y 1560 maps to 189 m north of 59th and y 2613 to 53 m north of 59th. Interpolate or extend at 136 / 1053 m per pixel. These controls leave space for the crosswalks and the separate hotel model.

The street fitting and widths are reconstruction choices. Distances are suitable for massing and circulation, with no claim of survey accuracy. The [placement code](../../../../tools/woodlawn_lots_1893.py) measures along the avenue from its nearest surveyed junction with the indicated cross street.

## Form and omissions

Yellow footprints support frame construction, pink masonry. Read D as a dwelling and F as flats. The use at 5729–31 Washington remains inferred. The `stories` field counts full floors above the basement. Half-storeys are recorded as attics where legible. The [house models](NEIGHBOR-DETAIL.md) use `frame`, `frame-bay` and `frame-row` for plain, projecting and adjoining timber fronts. The masonry equivalents are `brick` and `brick-row`, with `-attic` where the survey shows a half-storey. Dormers, sash, details of bays and porch shapes remain interpretations. The three building names in the notes come from the later map. Their use in 1893 remains unconfirmed.

The survey covers both sides of all five avenues through the two blocks, including vacant stretches. Cross-street frontages, hotels and sites with unresolved registration remain separate. In particular, the 5810 Monroe listing and the distant Fernwood Villa plan on sheet 8 do not justify placing a speculative house at the street. The 5830–32 Washington flats on sheet 9 adjoin the later Hotel Del Prado and conflict with the 1893 hotel parcel. Leave the pair out despite the 5830 address on page 207. A blank stretch can also represent a missing reading, a temporary lodging or a building facing another street.
