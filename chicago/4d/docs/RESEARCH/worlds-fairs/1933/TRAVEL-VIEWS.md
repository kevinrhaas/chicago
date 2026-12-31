# Travel and Transport Building

The July 1 model uses six registered parts on [Sanborn sheet 5](https://www.loc.gov/resource/g4104cm.g017901933/?sp=5). The first season’s *Official Guide* supplies three photographs and a plan. Read these alongside the [Keystone-Mast comparisons](TRANSPORT.md).

## The dome (T-4661)

The dome is two shapes, one inside the other. Sheet 5 draws a solid outline marked 15 feet, about 50 m in radius with twelve buttresses, and inside it a dashed folded outline marked 126 feet. The dashed outline has twelve ridges 31.9 m from the centre. The guide's "206 feet" across the clear floor fits inside those ridges. Earlier versions of the model (T-4572, T-4634) drew the tall wall as wide as the base, which made the building far too broad.

**The camera.** A [colour plate from Popular Mechanics, June 1934](https://chicagology.com/centuryprogress/1933fair20/) looks at one entrance across a pool. The camera stands on that entrance's axis, 138.6 m from the dome's centre.

| | |
| --- | --- |
| Stand | E 2474.2, N −5602.5, eye 1.7 m |
| Bearing | 163.0°, level |
| Focal length | 699 px on the 679 × 413 copy |
| Centre line, horizon | x 331.6, y 298 |

**The towers are not evenly spaced.** The plate and the guide's page 45 were fitted separately. Both put the twelve towers near 24°, 45° and 66° from each entrance's axis. Even spacing of 30° misses the masts by 57 px on one picture and 35 px on the other. The uneven spacing misses by 3.6 px and 12 px. The plan's buttresses stand at 23°, 45° and 67°, and the model uses those.

**Heights read from the plate:** base parapet 8.3 m, head of the wall 34.3 m, roof edge 36.5 m, crown 38.1 m, tips of the masts 46.8 m.

**The centre** was traced again on sheet 5 at E 2514.6, N −5735.0, with the east entrance facing 73°. Sheets 4 and 5 disagree about this building by 6 to 7 m. Sheet 5 is used.

**1933 and 1934.** The plate is from the second season, and much of the fair was repainted for it. Its colours agree with the 1933 guide as far as the guide goes: green dome, gold base. The exact shades are inferred. The pool, hedges and umbrella tables in the plate are not shown in the July 1933 model.

The three entrances share one design:

* [Page 45](https://archive.org/details/officialguideboo00centu/page/n52/mode/1up) shows a fan rising from a compact centre. The outer rays spread to the sides. The old rays rose almost parallel to the top rail. The model now carries the outer blades to the jambs and sets the folded edges in front of glazing. A half-round plate covers the roots. The [twilight view](https://calisphere.org/item/ark:/13030/kt896nc4qt/) shows light between the blades. The date and hours of that illumination remain uncertain.
* [Page 47](https://archive.org/details/officialguideboo00centu/page/n54/mode/1up) shows crossed diagonals below the high windows, a dark band of narrow vertical divisions and a side projection with two light stripes that turn at the shoulder. The model includes the diagonal grille, bars, folded side returns and a continuous underside to the canopy.
* [Page 221](https://archive.org/details/officialguideboo00centu/page/n234/mode/1up) labels the east bus entrance and the south entrance. A north opening also appears in plan. The treatment repeats on the three fronts by inference. The guide lists green for the dome, gold for the base, silver for the roof and red and blue for the walls. The exact shades and distribution across the wings are conjectural. The guide gives 124 feet here and 125 feet on page 47. The latter remains the roof dimension in the model.

## The long wings

[Page 46](https://archive.org/details/officialguideboo00centu/page/n53/mode/1up) shows four pale courses over three, rounded ends, projecting heads and slanted supports on individual feet. The upper shelf projects farther than the lower one. The model repeats this arrangement on the long eastern faces toward the fair. The photograph identifies no compass direction, so that choice and its extent are inferred. The rear retains the earlier window arrangement.

The number and size of bays, blade and brace counts, mounting depths, inclination, doors, hardware and finishes are estimates. The guide does not establish whether every entrance was open on July 1.

## Repeat the checks

Run `node tools/test_travel_views_1933.mjs` from the 4D source directory. It tests both detail levels against the scene data. The rays distinguish metal from glass, check the grille and canopy at each entrance, count raised strips on both wings and measure the rake and clearance of the supports. It also checks that the masts fall within 10.5 px of the colour plate.
