# Five state buildings at the 1893 fair

The Union News survey supplies the ground outlines and orientation. The elevations follow James W. and Daniel B. Shepp’s [World’s Fair Photographed](https://archive.org/details/sheppsworldsfair00shep_0) (1893) and the State Buildings chapter of William E. Cameron’s [The World’s Fair](https://archive.org/details/worldsfairbeingp00will). Each image link opens the corresponding scan. The survey constrains the footprints and Indiana’s three upper axes. [The directory and Werner photographs](STATE-PAVILIONS.md) supply additional measurements. High flagpoles and small ornaments can extend above a traced roof level.

- [California, page 351](https://archive.org/download/sheppsworldsfair00shep_0/page/351.jpg). Five grilles per wing, grouped narrow openings, layered tile roofs, old bells, corner belfries and a shallow dome over the square lantern. Curved lettering follows the mission front. The reverse elevation and placement of the garden palms are inferred.
- [Florida, page 369](https://archive.org/download/sheppsworldsfair00shep_0/page/369.jpg). The four projecting corners, sloping walls, continuous raised molding, small capped turrets and rows of palms follow the photograph. Cameron describes shell plaster, a planted court and a hanging garden. The gateway faces the eastern approach. Its shape and details are estimates. The moat is omitted.
- [Indiana, page 381](https://archive.org/download/sheppsworldsfair00shep_0/page/381.jpg) and [Jarvis stereo, Library of Congress 2022654587](https://www.loc.gov/item/2022654587/). Two square portal towers, Gothic dormers, projecting corbels, a continuous rounded veranda and an extra-wide end arch follow these views. The [Werner view, p. 247](https://archive.org/details/aas8217.0001.001.umich.edu/page/247/mode/1up) and directory support a 150-foot principal spire. Cameron gives 120 feet on a 100 by 150 foot parcel. The model uses 45.72 m at the east portal. The smaller end turrets at 25.6 and 26.2 m, west roof at 23 m and mirrored end entrance are estimates.
- [Missouri, page 401](https://archive.org/download/sheppsworldsfair00shep_0/page/401.jpg). The image shows a low petaled dome and two smaller cupolas. Cameron pages 509–510 describes a southeast entrance with a 70-foot dome and two 48-foot cupolas. This fits the photograph more closely than the 140-foot estimate in the advance guide and Shepp’s text. The corrected cap height of 21.336 m is measured from the site datum, as are the approximate wing height of 12.5 m and upper base of 11.8 m. The mast projects above the cap. The lettering curves around the drum.
- [Virginia, page 435](https://archive.org/download/sheppsworldsfair00shep_0/page/435.jpg). The Mount Vernon copy has eight tall piazza posts, horizontal siding, dark shutters, an iron rail, dormers, two chimneys and an open cupola that reaches 50 feet at its finial. The small detached buildings follow the survey. Cameron’s connecting colonnades would not span both gaps at the stated length, so the yard remains open.

Paint, planting, concealed sides, small ornaments, exact letters, flags, stair counts and short path connections are reconstructions. Doors remain closed. No interiors were added.

## A closer look at three photographed fronts

The readings below use `shepp_1893_fair_photographs` and `werner_1894_fair_photographs`. The latter volume records the fair after the fact. Neither volume gives an exposure date for these views. The photographs guide the architecture. They cannot settle the position of a flag, a particular door leaf or the precise colors on July 1.

### California

Compare the corner at the left of [Shepp’s view, p. 351](https://archive.org/download/sheppsworldsfair00shep_0/page/351.jpg) with the larger corner in [Werner, p. 233](https://archive.org/download/aas8217.0001.001.umich.edu/page/233.jpg). Two tiers of openings rise above the three straight slots on the long wall. A horizontal bar crosses each opening below its rounded head. The end wall has three smaller arched heads. Both nearby corner roofs in these photographs are domed. The wing grilles have two rows of crosses below the spring line.

The four corner towers now have hollow chambers with arched reveals on all four sides. Compare the changing view through adjoining openings as you round the corner. Werner mentions mission bells in the towers. The single hanging bell near each upper wing opening, its scale, the 34 cm reveals and the repetition at the far end are estimates. Both detail settings retain the two rows of crosses. Light draws fewer vertical divisions.

### Indiana

[Shepp, p. 381](https://archive.org/download/sheppsworldsfair00shep_0/page/381.jpg) and [Werner, p. 247](https://archive.org/download/aas8217.0001.001.umich.edu/page/247.jpg) show the divisions of the upper windows and the deep, stepped corbels below the tower gallery. The [Jarvis stereo pair](https://tile.loc.gov/storage-services/service/pnp/stereo/1s40000/1s46000/1s46500/1s46593v.jpg) shows the dormer pinnacles from the end. The two small windows beside the tower gable have square heads and a horizontal dividing bar. The model uses paired and triple sashes along the veranda. Full draws three projecting courses on each bracket. Light keeps the outer slope.

The portal towers look close in height in the stereo pair. The registered high eastern spire follows the 150 ft reading above. The photographs do not resolve the discrepancy with Cameron’s 120 ft or establish a separate elevation for every mark on the plan. The difference in the modeled tower heights remains provisional.

### Virginia

Look along the shaded porch in [Shepp, p. 435](https://archive.org/download/sheppsworldsfair00shep_0/page/435.jpg). Two shuttered windows on either side of the pedimented door precede narrower openings reaching the floor. The model interprets these as side doors. At the right end of the building the half-round window head sits above two shorter side lights. The end facing away from the camera repeats that group. The profile of the sill and the radial glazing bars are inferred.

[Werner, p. 245](https://archive.org/download/aas8217.0001.001.umich.edu/page/245.jpg) records the rail around the roof of the portico. It returns to the house at both ends. Its post spacing, the recessed faces on the eight square columns, the chimney caps and the closed doors are reconstructions.

### Visitor views

These positions are on mapped paving at walking height. They are useful for comparing details with the plates. They do not reproduce the original camera registrations. Coordinates are local metres, heading is degrees clockwise from north and pitch is degrees above horizontal.

| View | East | North | Heading | Pitch |
| --- | ---: | ---: | ---: | ---: |
| California corner towers and wing | 4271 | −10934 | 296.57 | 22 |
| Indiana western portal | 4279.85 | −10839.89 | 109.88 | 22 |
| Virginia porch and roof | 4576.5 | −10483 | 334 | 9 |
| Virginia doorway | 4562 | −10473.5 | 4.58 | 11 |

## Verification

Run `node tools/test_state_houses_two_1893.mjs` in the 4D directory. The isolated test uses the 1893 heightfield, compiled paving, nearby district footprints, actual Three.js batches and the walker. It checks a pickable roof, valid normals, wind data where present, the drawn tread heights, approach paving, ascent, stopping before the door and returning to grade on all eleven stair flights in both tiers. Additional rays check the open bell chambers along both axes, the hanging bells, the Indiana window and bracket profiles and the Virginia doors, porch rail and side lights. This does not measure browser or phone performance.

| Building | Full triangles | Light triangles | Flights |
|---|---:|---:|---:|
| California | 15,182 | 7,404 | 4 |
| Florida | 9,562 | 3,197 | 1 |
| Indiana | 15,028 | 7,210 | 4 |
| Missouri | 10,095 | 4,301 | 1 |
| Virginia | 5,442 | 2,436 | 1 |
