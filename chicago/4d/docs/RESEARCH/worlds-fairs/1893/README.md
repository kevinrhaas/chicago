# Jackson Park source trace (T-4029)

Source: Union News / Rand McNally, Chicago, 1893, 1:7,000. [Harvard Map Collection reproduction, public-domain marked](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg). Original scan is 5949 × 4338; SHA-256 `64cd826b2e1725576a88a58ed36ed3fb8d7c824f78cc568a5c7b426ea90ef227`. The scan is linked rather than vendored here.

Manual readings in `source-pixels.json` use the scan’s top-left origin. The source’s three lake-edge fragments stay open; the untraced gaps are not filled by straight shorelines. Four basins are traced separately, and Wooded Island is cut out of the lagoon. The Midway is outside these starter vectors, not assumed water. Piers and bridge decks are not part of the terrain here.

Nine existing [Wikimaps Warper controls](https://warper.wmflabs.org/maps/1790/gcps.csv) are included as raw numerical observations with blank landmark names; reuse only provisionally. Fit from source pixels to EPSG:26916, then subtract the 4D datum origin. RMS 6.49 m is agreement with the fit; maximum 13.21 m leave-one-out is an internal cross-check, not an independently verified historical error. Before terrain baking, add named landmarks and independent checks, compare to the [Chicago Park District’s 1893 drawing](https://www.chipublib.org/blogs/post/happy-birthday-frederick-law-olmsted/) and preserve uncertainty. No elevation was derived.

From this directory: `python build.py --check` with NumPy, PyProj and Shapely. The exported JSON uses project-local east/north metres, not RFC 7946 geographic coordinates.
