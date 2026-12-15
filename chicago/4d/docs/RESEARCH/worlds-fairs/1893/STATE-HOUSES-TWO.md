# Five state buildings at the 1893 fair

The Union News survey supplies the ground outlines and orientation. The elevations follow James W. and Daniel B. Shepp’s [World’s Fair Photographed](https://archive.org/details/sheppsworldsfair00shep_0) (1893) and the State Buildings chapter of William E. Cameron’s [The World’s Fair](https://archive.org/details/worldsfairbeingp00will). Each image link opens the corresponding scan. The survey constrains the footprints and Indiana’s three upper axes. [The directory and Werner photographs](STATE-PAVILIONS.md) supply additional measurements. High flagpoles and small ornaments can extend above a traced roof level.

- [California, page 351](https://archive.org/download/sheppsworldsfair00shep_0/page/351.jpg). Five grilles per wing, grouped narrow openings, layered tile roofs, old bells, corner belfries and a shallow dome over the square lantern. Curved lettering follows the mission front. The reverse elevation and placement of the garden palms are inferred.
- [Florida, page 369](https://archive.org/download/sheppsworldsfair00shep_0/page/369.jpg). The four projecting corners, sloping walls, continuous raised molding, small capped turrets and rows of palms follow the photograph. Cameron describes shell plaster, a planted court and a hanging garden. The gateway faces the eastern approach. Its shape and details are estimates. The moat is omitted.
- [Indiana, page 381](https://archive.org/download/sheppsworldsfair00shep_0/page/381.jpg) and [Jarvis stereo, Library of Congress 2022654587](https://www.loc.gov/item/2022654587/). Two square portal towers, Gothic dormers, projecting corbels, a continuous rounded veranda and an extra-wide end arch follow these views. The [Werner view, p. 247](https://archive.org/details/aas8217.0001.001.umich.edu/page/247/mode/1up) and directory support a 150-foot principal spire. Cameron gives 120 feet on a 100 by 150 foot parcel. The model uses 45.72 m at the east portal. The smaller end turrets at 25.6 and 26.2 m, west roof at 23 m and mirrored end entrance are estimates.
- [Missouri, page 401](https://archive.org/download/sheppsworldsfair00shep_0/page/401.jpg). The image shows a low petaled dome and two smaller cupolas. Cameron pages 509–510 describes a southeast entrance with a 70-foot dome and two 48-foot cupolas. This fits the photograph more closely than the 140-foot estimate in the advance guide and Shepp’s text. The corrected cap height of 21.336 m is measured from the site datum, as are the approximate wing height of 12.5 m and upper base of 11.8 m. The mast projects above the cap. The lettering curves around the drum.
- [Virginia, page 435](https://archive.org/download/sheppsworldsfair00shep_0/page/435.jpg). The Mount Vernon copy has eight tall piazza posts, horizontal siding, dark shutters, an iron rail, dormers, two chimneys and an open cupola that reaches 50 feet at its finial. The small detached buildings follow the survey. Cameron’s connecting colonnades would not span both gaps at the stated length, so the yard remains open.

Paint, planting, concealed sides, small ornaments, exact letters, flags, stair counts and short path connections are reconstructions. Doors remain closed. No interiors were added.

## Verification

Run `node tools/test_state_houses_two_1893.mjs` in the 4D directory. The isolated test uses the 1893 heightfield, compiled paving, nearby district footprints, actual Three.js batches and the walker. It checks a pickable roof, valid normals, wind data where present, the drawn tread heights, approach paving, ascent, stopping before the door and returning to grade on all eleven stair flights in both tiers. This does not measure browser or phone performance.

| Building | Full triangles | Light triangles | Flights |
|---|---:|---:|---:|
| California | 14,628 | 5,876 | 4 |
| Florida | 9,562 | 3,197 | 1 |
| Indiana | 13,788 | 7,236 | 4 |
| Missouri | 10,095 | 4,301 | 1 |
| Virginia | 3,556 | 1,476 | 1 |
