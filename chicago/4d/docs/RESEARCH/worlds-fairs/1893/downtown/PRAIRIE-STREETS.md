# The drive to Prairie Avenue on July 1, 1893

From Congress, follow Michigan Avenue south, turn east at Sixteenth, cross Indiana and turn south onto Prairie Avenue. The route ends at Twenty-second. The added street network totals 5.20 km across nine named streets. The long section of Michigan south of Congress is a connection only. Its intermediate crossroads and street fronts remain unmodeled.

## Evidence for the route

[Rand McNally's 1893 guide, pp. 232–235](https://archive.org/details/randmcnallycosbi00lawr/page/232/mode/1up) directs the reader east from Michigan Boulevard by Sixteenth to Prairie. The Pullman grounds description on p. 234 places Eighteenth between the residence and the private park at Calumet. The guide closes the drive at Twenty-second. The street display retains the downtown map's name Michigan Avenue.

[The 1891 Greeley-Carlson atlas reproduction](https://chicagology.com/chicagostreets/prairieavenue/) shows the curve from Eighteenth into Calumet, the long blocks on Prairie and the crossings at Sixteenth, Eighteenth, Twentieth, Twenty-first and Twenty-second. Neither Seventeenth nor Nineteenth crosses Prairie here. Robinson's 1886 plate 10 corroborates the first long block. The [1892 Rand northeast sheet](https://www.lib.uchicago.edu/e/collections/maps/chi1890/G4104-C6-1892-R3-NE.html) also puts Indiana between Michigan and Prairie at Sixteenth.

## Registration and uncertainty

- Congress uses the exact southern endpoint in `street_centerlines.geojson`. The straight Michigan segment reaches the earlier project registration at Sixteenth (E 1137.10, N −2949.80 m). The 1871 name rulings and named centerlines provide a check on continuity. The earlier model divides the Eighteenth–Calumet bend at a different point and includes a fork along Twenty-second. We follow the atlas through the bend and keep Twenty-second continuous to Calumet.
- To align the walks with the same houses, `tools/prairie_streets_1893.py` averages opposing carriageway edges from [the registered Prairie grid](../../../prairie_1904_street_grid.md). The grid derives from 1911 Sanborn sheets 20, 27, 28 and 35. Its use for July 1893 is an inference based on the earlier street evidence. At shared sheet edges the code combines intersections within a metre and rejects larger conflicts. The Calumet curve uses a 0.23 m simplification tolerance.
- The rendered widths are estimates. The registered 66-foot reservations receive 11.5 m of road, the narrower 50-foot Sixteenth gets 9 m and Michigan keeps the existing downtown 12 m width. The color and exact curb positions remain uncertain. The later grid uses Chicago's 1905 sidewalk code for proportions. Treat the division of the reservation as a reconstruction for 1893.

## Sidewalks and elms

[Picturesque Chicago, 1892, plate facing p. 199](https://archive.org/details/picturesquechica00baltiala/page/n220/mode/1up) looks south from Eighteenth. It shows the pale walk, grass verge, raised stone curb, occasional paving between walk and curb and a file of trees nearer each curb. The reconstructed trees use the American elm form because of the tall bare trunks and arching crowns. The plate leaves the species unnamed. The tree positions, 8–10 m intervals, approximate heights and carriage walks are illustrative. The rendering leaves gaps in the files for the two registered viewpoints.

The walk follows 31 block faces, including the curve into Calumet. The outer quarter of the later parkway is left free as a gutter allowance to accommodate differences between sheets. The model places the curb top 12 cm above terrain and estimates 1.52 m paving lengths. Only the eight Prairie faces receive tree files. The renderer passes 157 stems to the shared seasonal tree layer. Run `node tools/test_prairie_walks_1893.mjs` to check both detail levels on the actual heightfield, including the house and stoop positions.

Run `python3 tools/test_prairie_streets_1893.py` from `chicago/4d`. It compares the compiled batches, checks the exact joins from Congress to both Prairie stops, and checks the full bands against the water mask and all 182 registered parcels. The minimum margins are 62.99 m from water and 3.05 m from parcel edges. The earlier named centerlines pass within eight metres of every node. That comparison measures agreement between registrations, independent of the historical accuracy of each.
