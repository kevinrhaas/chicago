# State, Wabash and Michigan south of Congress on July 1, 1893

State Street and Wabash Avenue continue south from the Congress terminal district to Sixteenth Street. Nine streets connect both to Michigan Avenue. The 41 new carriageway strips cover 6.74 km, including the approaches to the Illinois Central station and the continuation of Indiana Avenue north to Fourteenth. The [Michigan drive](PRAIRIE-STREETS.md) already runs to the turn for Prairie Avenue at Sixteenth. The cross streets meet this same pavement.

## Street evidence

The [Greeley–Carlson Second Atlas, volume 1, 1891–92](https://dc.library.northwestern.edu/items/bb118ea9-6fbc-4fe5-a335-f68710ed5c8f) supplies the block pattern. Scans courtesy of Northwestern University Libraries.

- [Section 9](https://iiif.dc.library.northwestern.edu/iiif/3/18bcb916-2d41-4a33-a616-c8d2d6281ed3/full/1400,/0/default.jpg) places Congress and Harrison across the three principal streets.
- [Section 11](https://iiif.dc.library.northwestern.edu/iiif/3/b5d93630-4eba-459c-ac60-2b5e2806b6a6/full/1400,/0/default.jpg) shows Harrison Street, Hubbard Court, Peck Court, Eldridge Court, Harmon Court and Twelfth Street in order. The courts retain their period names. No second crossing for Polk extends east from State. The atlas shows the southern edge of Lake Park before the new station.
- [Section 13](https://iiif.dc.library.northwestern.edu/iiif/3/8a5bf8fb-685b-45d3-bc40-f2fa1302c5c2/full/1400,/0/default.jpg) continues through Thirteenth and Fourteenth to Sixteenth. The railway cuts across this last long block. There is no through Fifteenth Street here. Indiana runs north from Sixteenth at least to Fourteenth. The reconstruction ends there pending a closer registration of the waterworks and tracks.

[Rand McNally's guide, 1893, pp. 88–89](https://archive.org/details/randmcnallycosbi00lawr/page/88/mode/2up) locates the Kimball Building at Harmon Court and Michigan Boulevard. It distinguishes the new Twelfth Street Station frontage on Lake Park Place, formerly Park Row, from the baggage court toward Twelfth. The model follows that distinction. Lake Park Place reaches E 1255, N −2048 and Twelfth reaches E 1215, N −2146. Thirteenth ends at E 1191.3, N −2332, short of the railway grounds. All three eastern cutoffs are estimates. The guide describes a viaduct westward from Wabash. This pass represents only the plan alignment of Twelfth between Wabash and State. The road surface still follows terrain there.

## How the grids meet

The three Congress corners use the endpoints in `street_centerlines.geojson`. The [registered Rand McNally northeast sheet](CONGRESS-TERMINAL.md) gives about 154 m between Congress and Harrison. This distance leaves the elevated terminal clear of Harrison and moves the crossing roughly 11–17 m south of the earlier project registration.

From Hubbard south, `tools/south_streets_1893.py` takes junction controls from the project’s 1871 `core_platted` streets where the atlas confirms the connections. The [street name rulings](../../../../../data/context/1871/street_names_1871.json) use Mitchell's 1870 map and Edwards' 1871 directory for the courts. The code projects each eastern junction onto the registered Michigan drive, then joins the existing Sixteenth and Indiana streets at their shared corners. The selected widths are estimates for the traveled strip. The avenues receive 12 m, Twelfth and Sixteenth receive 9 m, and other cross streets receive 10.5 m. The atlas reservations also include space for sidewalks and curbs. Exact paving and gradients remain unresolved.

Run `python3 tools/test_south_streets_1893.py` from `chicago/4d`. The check compares the compiled streets to the builder, follows connections through every block and tests the full widths against the Congress terminal, water and the 182 registered Prairie parcels. The minimum margins are 68.33 m to water and 8.71 m to parcel boundaries.

The test also compares the start, midpoint and end of 40 strips with earlier or later named lines. It allows 18 m on Harrison and 10 m elsewhere against the 1871 grid. The eastern approach on Twelfth extends beyond the older line, so it uses the measured 1904 alignment within 11 m. State, Indiana and Sixteenth also pass within 12 m of measured 1904 lines. The guide supplies the separate check on Lake Park Place. These distances measure agreement between model registrations. They do not establish precise 1893 survey positions or the survival of adjacent buildings.
