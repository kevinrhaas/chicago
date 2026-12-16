# Cottage Grove and Ellis avenues

Start at 57th Street on Cottage Grove. Five shop bays on the east side give way to a long frame hotel, then two small houses. On Ellis south of the Midway, compare the four-storey flats just off 60th with the open block between 62nd and 63rd. South of 63rd the two-storey rows return, with a run of deeper flats on the west side at 6404–16.

## What the evidence supports

[The survey](hyde_lots.csv) records **75 frontages** from the 1895 Sanborn plans. They include 40 house fronts, two cottages, 25 flat building fronts, seven shop bays and one hotel. Some rows divide one building at its entrances. Others combine several numbers under one roof. The plans support a reconstruction of the scale and spacing of development. They do not establish which buildings were complete on July 1, 1893.

All 75 `locator` cells are blank. I found no corresponding number under the relevant street headings in the 1893 *Chicago Blue Book*. Compare [Cottage Grove, pp. 93–94](https://archive.org/details/chicagobluebooko1893chic/page/93/mode/2up), [Ellis, pp. 96–103](https://archive.org/details/chicagobluebooko1893chic/page/96/mode/2up) and [Woodlawn Park, pp. 784–788](https://archive.org/details/chicagobluebooko1893chic/page/784/mode/2up). In the [OCR text](https://archive.org/download/chicagobluebooko1893chic/chicagobluebooko1893chic_djvu.txt), read lines 12690–12779, 13158–14107 and 146023–146618, counting from one with blanks included. Woodlawn Park lists other avenues with some of the same numbers. The register selected only certain households.

See the [1892 directory review](WOODLAWN-ADDRESSES.md) for independent address matches such as 5741 Cottage Grove and 5704 Ellis. Only a separately supported number can appear in the scene. Neither source confirms the identity of a later tenant. Names in the notes, including Hotel Florida and Varsity Flats, come from the **1895** plans.

## Reading the plans

Use the Library of Congress [Sanborn-Perris survey of Chicago, volume 16](https://www.loc.gov/resource/g4104cm.g01790189516/). Measure in pixels from the upper left, preserving aspect ratio. Use 5,200 pixels of height for all sheets except 28, which uses 3,000. Resize the linked JP2 files for sheets 19 and 41 to 5,200 pixels high. On sheets 19 and 20 north is to the left. On the rest it is up.

| Sheet | Frontage | Avenue axis | Reference crossing | Rows |
| --- | --- | --- | --- | ---: |
| [4](https://tile.loc.gov/image-services/iiif/service:gmd:gmd410m:g4104m:g4104cm:g01790189516:01790_16_1895-0004/full/,5200/0/default.jpg) | Cottage Grove east, 57th–59th | x 489, 495 respectively | 57th y 160, 58th y 2620 | 12 |
| [5](https://tile.loc.gov/image-services/iiif/service:gmd:gmd410m:g4104m:g4104cm:g01790189516:01790_16_1895-0005/full/,5200/0/default.jpg) | Ellis west, 57th–59th | x 2913 | 57th y 136 | 2 |
| [19](https://tile.loc.gov/storage-services/service/gmd/gmd410m/g4104m/g4104cm/g01790189516/01790_16_1895-0019.jp2) | Ellis west, 60th–61st | y 215 | 60th x 508 | 7 |
| [20](https://tile.loc.gov/image-services/iiif/service:gmd:gmd410m:g4104m:g4104cm:g01790189516:01790_16_1895-0020/full/,5200/0/default.jpg) | Ellis east, 60th–61st | y 5041 | 60th x 471 | 11 |
| [28](https://tile.loc.gov/image-services/iiif/service:gmd:gmd410m:g4104m:g4104cm:g01790189516:01790_16_1895-0028/full/,3000/0/default.jpg) | Ellis both sides, 61st–63rd | x 1018 | 61st y 65 through 6136, then 62nd y 1476 | 12 |
| [41](https://tile.loc.gov/storage-services/service/gmd/gmd410m/g4104m/g4104cm/g01790189516/01790_16_1895-0041.jp2) | Ellis both sides, 63rd–65th | x 1663 for 6300s, 1654 for 6400s | 65th y 5094 | 31 |

Approximate the main envelope as a rectangle including projecting bays and porches. Use party walls for attached units, or approximate equal entrance intervals where divisions are unclear, as at 6005–11 Ellis. Take 186 pixels for 50 feet (15.24 m), or 107 pixels on sheet 28. Subtract 0.16 m from the frontage for separation and round dimensions to tenths of a metre. Measure perpendicular from the avenue axis to the center for `offset_m`. Subtract the center coordinate along the avenue from the reference crossing coordinate and scale to metres for `along_m`, positive north. For example, 6020 Ellis on sheet 19 occupies x 1408–1504 and y 410–678. Its 7.7 × 22.0 m envelope sits 77.7 m south of 60th Street and 27.0 m west of Ellis.

The [1893 street alignment](NEIGHBORHOOD.md) includes a roughly 62 m jog in Ellis at 63rd. Measure the sheet 41 sites north from 65th to stay on the southern leg. Neither plan shows 64th running through this stretch of Ellis. The open 6200 block on sheet 28 remains clear. An open space in 1895 could still have held temporary fair buildings two years earlier.

## Model choices

Yellow indicates frame construction and pink masonry. Read D as a dwelling, F as flats and S as a store. Count full floors above the basement. The [fronts](NEIGHBOR-DETAIL.md) simplify bays, mixed materials and porches. At 5709 Cottage Grove the end bay keeps the shape of its shop range. The plan labels it a mission in 1895. Its earlier use is uncertain.

The survey covers the indicated avenue faces, excluding detached outbuildings and cross-street fronts. It omits the 60th Street wing adjoining 6001 Ellis and the row of shops facing 63rd on sheet 41. At 6102 and 6106 Ellis the flats share a single envelope. The short 6331–33 range includes a middle door marked 6331½. Its three attached dwellings share one model.
