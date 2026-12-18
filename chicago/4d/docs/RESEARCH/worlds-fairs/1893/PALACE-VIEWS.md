# Palace of Fine Arts from North Pond

For the July 1, 1893 walk, stand on the terrace east of the main entrance.
Look north at the colonnade, then follow it east to the projecting corner.
The middle portico, central dome, annex outlines and collision limits are
unchanged. See the [earlier elevation study](ELEVATIONS.md#palace-of-fine-arts--north-pond)
for the portico and its camera fit.

## Reading the photographs

* [Official Views, plate 59](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_59)
  shows the long openings on both sides of the entrance. Eleven free shafts
  divide each gallery into twelve bays. The old layout put a shaft in the
  middle of each bay, adding a twelfth column.
* [Plate 60, section of the south front](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_60)
  separates the eleven shafts on the east from the columns attached to the
  end wall. In the 1,108 pixel scan their centres are near x = 453, 470,
  487, 505, 524, 544, 564, 585, 608, 631 and 656. Dark low rails cross the
  bays. Above the cornice, pairs of crossed grilles alternate with broad
  piers. At the corner two engaged Ionic shafts divide three framed fields
  with round reliefs near the capitals.

The two photographs also correct the earlier reading of the southern roofs.
In plate 60 the gable at the end of the colonnade stands against the drum
and the clerestory. The former 18 m round corner cap obscured that view.
Plate 59 shows the low gables on both sides. The renderer now continues each
south gable back to the flat roof, retaining the plan and the two unverified
northern caps. The central dome remains in place.

## Liberties and checks

The plates support the column count and the silhouettes. The wall relief,
metal colour, grille thickness and lower rail pattern are estimates. The
model repeats the clearer eastern details at the western corner and across
the short returns. The gable peak uses the existing 13.6 m pediment height.
The roof behind it runs back 5 m, an estimate bounded by the corner wall
depth. These views do not establish a July 1 installation date for each
fitting.

Run `node tools/test_palace_views_1893.mjs` from `chicago/4d`. In both Full
and Light the test probes the actual mesh across both galleries, the paired
upper grilles, openings in the low rails and the four corner elevations.
It checks the roof profiles from above. The simulation keeps the upper
crosses in Light and omits the smaller lower diagonals.
