# Sixteenth Street at Indiana on July 1, 1893

Follow Sixteenth east from Michigan. West of Indiana, eight houses stand in front of a six-storey chair warehouse. East of Indiana, nineteen houses face the street and eight detached buildings line the private alley. The model treats all 36 as reconstructions. It uses the earlier atlas for the plan, then checks house numbers against the 1893 directory.

## Reading the north side of the street

The [Chicago Blue Book for 1893, p. 179](https://archive.org/details/chicagobluebooko1893chic/page/179/mode/1up) lists 2, 4, 6, 34 and 36 among the houses in these two runs. Its street index puts even numbers on the north side, increasing west from the lake. Only those five carry the directory citation. The other numbers follow printed map numbers and interpolation at party walls. The directory also lists 68, across the alley west of this study. Occupants and exact dates of residence remain outside the model.

The map readings below are from the Greeley–Carlson atlas of 1891–92, volume 1, courtesy of Northwestern University Libraries. Compare [Robinson’s earlier plate 10](../../../CONTEXT-REUSE-1893.md) for the extent of the connected fronts. The 1904 inventory groups on that plate provide leads. Their division into rectangles and the dwelling classifications sometimes obscure the use or the number of buildings.

| 1904 plan group | Atlas reading | Use in 1893 |
| --- | --- | --- |
| 63 and 71 | Turntables and engine houses east of Indiana on [section 14](https://iiif.dc.library.northwestern.edu/iiif/3/f693cd2c-d682-4aed-a011-880cece4071a/full/2200,/0/default.jpg) | Exclude as dwellings. [The earlier round house](FIRE-SITES.md) still needs identification after the changes at Central Station. |
| 68 and 70 | Frame buildings near the gutter. [Section 13](https://iiif.dc.library.northwestern.edu/iiif/3/8a5bf8fb-685b-45d3-bc40-f2fa1302c5c2/full/3500,/0/default.jpg) shows an ice house and curving tracks here. | Hold both older outlines. The chair warehouse south of the tracks comes directly from section 13. |
| 72 | Two two-storey structures marked with crosses behind the eastern lots on [section 14, block 30](https://iiif.dc.library.northwestern.edu/iiif/3/f693cd2c-d682-4aed-a011-880cece4071a/380,11305,2290,935/1630,/0/default.jpg) | Model the two on the alley, with carriage doors inferred. Six more alley buildings at the Indiana end come directly from section 14. |
| 75 | The continuous masonry run east of Indiana in block 30 | Eighteen adjoining envelopes. The yellow frame building at 2 is a separate atlas reading. |
| 76 | The partial frontage west of Indiana continues to an 18 ft alley on [section 13, detail](https://iiif.dc.library.northwestern.edu/iiif/3/8a5bf8fb-685b-45d3-bc40-f2fa1302c5c2/8910,10650,1100,1290/910,/0/default.jpg) | Eight three-storey houses, with six 20 ft frontages between two of 20 ft 8 in. |

## Registration and uncertainty

Use the Indiana junction and the two bearings of the registered [Sixteenth Street segments](PRAIRIE-STREETS.md). Each block starts 33 ft from the Indiana centreline. On the linked 1,630 px section 14 detail, measure east from x = 86 at about 0.103 metres per pixel using the 25 ft lots. The first seven houses have two storeys. Five three-storey fronts between x = 509 and 803 occupy four subdivided lots. Four wider three-storey fronts continue to x = 1094. The two projecting four-storey fronts and a three-storey frame house complete the row. Separate the party walls by 12 cm for rendering. Fit the northeast rear envelope inside the diagonal railway boundary.

The warehouse retains the printed 161 ft 4 in block width. The model shortens its depth to 20.1 m to keep the existing railway reserve clear. Depths and setbacks elsewhere are approximate, with narrow rear wings included in rectangular envelopes. Stone facing, colours, openings, roof forms, carriage doors, stoops and the conversion from floor counts to metres are estimates. The reconstruction assumes continuity from the atlas to July where no later evidence intervenes. A matching plan or address alone supplies no construction or demolition date.

Run `python3 tools/test_south_fronts_1893.py` and `node tools/test_south_fronts_1893.mjs` to check the envelopes and picking in both detail settings. Use `python3 tools/context_reuse_1893.py --source 1904 --medium --pre1893-plan --outside-fire --rows 7` to follow all seven leads to the compiled context.
