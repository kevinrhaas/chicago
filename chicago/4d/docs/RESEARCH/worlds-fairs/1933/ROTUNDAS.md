# The two round panorama buildings of the 1933 Midway (T-4658)

Two large round halls stood on the Midway in 1933, each built round one enormous painting. The **Panthéon de la Guerre** showed the World War. The **Battle of Gettysburg** showed the Civil War battle. The April 1933 Sanborn plan draws neither, so both are placed and measured here from pictures.

## What the sources say

- The [Official Guide](https://archive.org/details/officialguideboo00centu) calls the Panthéon "the most famous panorama in the world", shown "in its own building on the midway near Twenty-fifth street", with the battlefields of France and Belgium and "6,000 life-size figures". Its tour of the Midway (p. 218) lists "The Pantheon of War (40c—children 15c)".
- The same Guide invites visitors to "the thrilling action of the Battle of Gettysburg, which was here in '93", and names it again among the Midway's attractions.
- Both names are lettered on the [Koss panorama](https://www.loc.gov/pictures/item/2007663371/) (Library of Congress ds.05672) and can be read on the buildings themselves.
- [Postcard 18](https://www.loc.gov/pictures/item/2025665694/) (pcrd.1a04048) looks down on the Gettysburg drum from the northwest.

No description, plan or colour picture of either building was found.

## Where the panorama was taken

Seven landmarks already in the model fix the Koss camera at E 1654.8, N −3725.9, with its eye about 69 m above the fairground. In the 19,820 × 3,118 scan the bearing in radians is (x − 1393.0) / 6542.4, and one radian of height is the same 6,542 pixels. The landmarks fit to about 2 milliradians, which is 1.5 m at these distances. The [Kaufmann & Fabry panorama](https://www.loc.gov/pictures/item/2007663370/) was taken about 19 m away, too close to measure depth from the pair.

| | Panthéon de la Guerre | Battle of Gettysburg |
| --- | --- | --- |
| Centre in the scan | x 16,222, bearing 129.9° | x 17,571, bearing 141.7° |
| Half-width | 206 px | 164 px |
| What sets the distance | The one empty plot on the plan, between the Cyclone and the Oriental Village | Postcard 18: west of the drive, just north of the Duke Mills show |
| Centre used | E 2170.0, N −4156.0 | E 2116.5, N −4310.0 |
| Width | 42.8 m | 37.4 m |
| Eave | 19.4 m | 16.0 m |
| Top | 27.2 m | 23.6 m |

The Panthéon could stand up to about 10 m nearer or farther along the line of sight, and its size would change by 1.5 percent. The Gettysburg centre is good to about 3 m. Its inside wall comes to about 370 ft round, close to the length of the cyclorama paintings of the 1880s.

## What the pictures show

**Panthéon de la Guerre.** Sixteen flat sides. A thin dark eave, then white, dark, white and dark bands, then plain panelled wall. PANTHEON runs across four of the sides facing the city, with no letter over a corner. The roof is a low pale cone with ribs and a white ventilator on a neck. A long white hall with a low gable runs from the drum toward the drive. At its street end stands a tall flat pylon with PANTHEON down its face, two blades on top, dark and pale fins at its foot, and a dark marquee over a dark entrance.

**Battle of Gettysburg.** A smooth round pale drum. A white cornice carries BATTLE OF GETTYSBURG, over a dark row of small brackets. A dark low cone rises to a ring of louvres under its own paler cone. The postcard adds a ring of thin staffs, a downpipe, a white ticket booth toward the drive, five small trees and open paving to the north and east. A smaller sign of two lines hangs lower on the wall. It cannot be read, so the model shows two dark strips.

## The plan and the pictures disagree

The plan's sheet is marked "From Plans". It puts seven Oriental Village buildings on the west side of the drive where both 1933 pictures show the Gettysburg drum, open paving and a swing ride. Those seven outlines are left out of the model. The gate and three low rows at the north end stay. The swing ride, northwest of the drum near E 2097, N −4268, is not built. The postcard also shows the village's east side built differently from the plan, with a second large dome at its south end. That is not changed here.

## What is reconstructed

- Every colour. The pictures are black and white, and the card's tint is not evidence.
- The Panthéon's doors, pay windows, porch, marquee lamps, the sign over the doors and the colours of its flags.
- Gettysburg's entrance. It is placed on the side facing the drive, which neither picture shows.
- The sides of both buildings turned away from the city, and the paving before the Panthéon.
- The night lighting, which follows the Guide's general account of the Midway ([NIGHT.md](NIGHT.md)).

The paintings inside are not shown. The buildings cannot be entered.

## Review stands

Positions are metres east and north. The bearing is clockwise from north and the last figure is the vertical field of view.

| View | East | North | Bearing | Pitch | Height | Field |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Koss panorama, Panthéon | 1654.8 | −3725.9 | 130.4° | −4.2° | 69 m | 4.6° |
| Koss panorama, Gettysburg | 1654.8 | −3725.9 | 141.7° | −4.4° | 69 m | 4.6° |
| Panthéon from the drive | 2114.5 | −4150.0 | 111.4° | +12° | eye | 60° |
| Gettysburg from the north | 2126.0 | −4263.5 | 194.9° | +10° | eye | 60° |

`node tools/test_villages_1933.mjs` checks that each drum fills the same strip of the panorama that it fills in the photograph.
