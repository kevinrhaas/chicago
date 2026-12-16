# State Street and Wabash Avenue, July 1, 1933

From the South Side Elevated, look west toward State and east toward Wabash. Two adjoining surveys show large blocks of built ground around the tracks, interrupted by open courts and railway approaches. The reconstruction adds 457 grouped buildings between the western terrain boundary and the [existing South Side blocks](SOUTH-WALLS.md). The groups share the same wall materials and rendering batch. They do not identify individual properties.

## Evidence

The original USGS [Englewood](../../../../data/sources/usgs_englewood_1929.json) and [Jackson Park](../../../../data/sources/usgs_jackson_park_quadrangle_1929.json) quadrangles were surveyed in 1926 and published in 1929 at 1:24,000. The Englewood scan bears a December 9, 1929 stamp. The two other 1929 catalogue entries are later reprints. The [July 1933 Lake Survey chart](../../../../data/sources/us_lake_survey_chicago_harbor_july_1933.json) controls the streets and rail approaches.

The 547 building centres in the earlier 1904 context between E 800 and 1105 and N −7110 and −1960 are all marked `project`. The reconstruction uses that layer's local height and colour samples for masonry flats, house rows, shops and business blocks. There is no evidence here of specific buildings surviving from 1904. The July occupancy, individual elevations, entrances, setbacks and heights remain uncertain.

## Registration and checks

Warp both GeoPDFs with the command in [the context registration inputs](../../../../data/traces/century_progress_1933/context_inputs.json). Run the following from the 4D source directory, substituting the local filenames of the two warped sheets. The first command is only needed to reproduce [the stored survey readings](../../../../data/traces/century_progress_1933/elevated_blocks_ink.json).

```sh
python tools/fair_elevated_blocks_1933.py englewood.tif jackson-park.tif
python tools/build_fair_context_1933.py --check
python tools/test_elevated_blocks_1933.py
python tools/test_elevated_streets_1933.py
```

The common 4 m grid is cropped by 40 rows at the north. The sheets meet near column 71 in the north and 61 in the south. As in the adjoining study, a pixel counts as dark if all three channels are below 88. The compiler omits rail yards and the 16th Street rail crossing, reserves the streets and stairs, then groups contiguous dark pixels. Groups smaller than 28 cells are omitted in this strip. The drawing scale cannot distinguish a building from a row of lots. The 13 m clearance on either side of the track axis and the 20 m half-width at eight stations are model allowances. The additional 33rd Street platforms fit the existing space, with at least 17 m to the nearest building from the track centreline. The test checks all occupied cells, each of the nine station approaches, distance to roads, separation of footprints, wall profiles and the size of the exported data.
