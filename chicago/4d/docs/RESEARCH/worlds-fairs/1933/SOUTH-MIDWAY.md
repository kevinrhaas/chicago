# The south Midway from its photographs (T-4661)

The stretch of the 1933 Midway between the Belgian Village and Flying Turns was first laid out from the April 1933 Sanborn plan. That plan is marked "From Plans" and was drawn before the Midway was built. Two pictures of the finished fair show a different place. This note records how their cameras were found, what was read through them and what the model now follows.

## The two pictures

| | [Koss panorama](https://www.loc.gov/pictures/item/2007663371/) | [Postcard 18](https://www.loc.gov/pictures/item/2025665694/) |
| --- | --- | --- |
| What it is | Library of Congress ds.05672, 19,820 × 3,118 px | Curt Teich card, pcrd.1a04048 |
| Camera | E 1654.8, N −3725.9, eye 68.5 m | E 1687.0, N −4111.9, 236.4 m up |
| Scale | 6,542.4 px to the radian, all the way round | focal length 11,141 px |
| Direction | bearing in radians = (x − 1393) / 6542.4 | about south-east over the Midway |
| Good for | the fence, the drive, every front that faces the city | plans of roofs, courts and the ground behind the fronts |

A point on the ground at distance d falls at y = 1291 + 6542.4 × (68.5 − height) / d in the panorama. So the foot of a wall gives its distance directly. One pixel is about 7 cm across at 450 m. In distance, one pixel at the foot of a wall is worth about 0.45 m. The two cameras agree to about 2 m where both see the same corner.

## The striped fence and the drive

The Midway's back fence is the row of cream and blue panels. The foot of every panel from x 16,150 to 17,820 was read off the scan and put on the ground. The panels come out 5.9 m long on average from one end to the other, with no trend. A wrong distance would have stretched them at one end, so this checks the line.

The photographed fence stands 5 to 24 m nearer the lake than the plan's. The Inner Drive follows it at the same offset. In front of the fence the panorama also shows

- a wide drive between the two villages, about 8 m wider than farther north;
- a second roadway to the west, edged with white guard posts about 3.6 m apart;
- a wide fork joining the two near 25th Street, and open grass between them with no parked cars.

The last bend of the second road, behind the fence line, is out of sight and is reconstructed. The railway tracks beyond it are not changed.

## The coaster

The Cyclone's course is now set on the lines of sight to its hills. The lift is on the left with its top at about 18.2 m, the high turn is by the lake, and the train runs back to a wide loop that rises over the Midway at the right-hand end. The dark lettered arch stands inside the high turn, square to the city. The plan's nested ovals fill the middle, where the photograph shows only a tangle of rails. See [CYCLONE.md](CYCLONE.md).

## The Oriental Village

The gateway, the two large onion domes and the courts stood about 35 m south-east of where the plan puts them. In the panorama the domes are centred at x 17,096 and x 17,241. `tools/test_village_arcade_1933.mjs` checks that the model's towers fall within 12 px of those marks. The street front, the south court, the gates and the show tent with six poles in a row by the lake follow the postcard. The north courts are partly hidden in both pictures and are reconstructed. See [VILLAGE.md](VILLAGE.md).

## Beside the village

- **Shops and stands** between the Panthéon and the village: a flat-fronted shop, a shop with awnings, a stand shaped like a boat, a lunch stand, two umbrella stands and two tall sign boards. The words on the boards cannot be read, so the model shows bars and shapes where they are.
- **A swing ride** on slanting legs in front of the Battle of Gettysburg.
- **A row of eight small gabled sheds** behind the village, toward Flying Turns.
- **A round building without a roof** at the village's south side, and a low dark-roofed building beside Gettysburg.

None of these has a readable name. They are labelled by what they look like.

## What is reconstructed

Every colour, since both pictures are black and white under any tint. Doors and windows on sides neither camera sees. The goods on the stands, the flags' cloths, the number of swing cars, the lamps at night, and the inside of every building.

## Known differences that remain

- The Belgian Village stands about 11 m from where the panorama shows it.
- Old Heidelberg follows the plan. The panorama shows a different group of roofs there.
- A curved shell beside the swing, near E 2122, N −4276, and a long pale canopy inside the coaster's wide loop are not built.
- The asphalt in the photograph is lighter than the model's.

## Review stands

Positions are metres east and north. The bearing is clockwise from north and the last figure is the vertical field of view.

| View | East | North | Bearing | Pitch | Height | Field |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Koss panorama, whole south Midway | 1654.8 | −3725.9 | 132° | −5° | 68.5 m | 9° |
| Koss panorama, onion domes | 1654.8 | −3725.9 | 138° | −5° | 68.5 m | 4° |
| Postcard 18 | 1687.0 | −4111.9 | 117° | −22° | 236.4 m | 11° |
| Village front from the street | 2113.0 | −4236.0 | 116° | +5° | eye | 65° |
