# Walking south from Congress Street on July 1, 1893

The downtown scene now has walks on both sides of State Street, Wabash Avenue and Michigan Avenue as far as Sixteenth. On [Indiana Avenue](INDIANA.md) they extend from Fourteenth to Sixteenth. At street level the notable change is around Twelfth, where the approach to Central Station passes between files of planted trees. Michigan offers a wider walk behind a grass verge. The west side narrows alongside the Auditorium Extension.

## Historical evidence

[Rand McNally’s 1893 guide, view on p. 89](https://archive.org/details/randmcnallycosbi00lawr/page/89/mode/1up) looks south across Lake Park Place and Twelfth Street. The view places trees in lines between the road and the frontage. The reconstruction follows the two sides of Michigan and the east side of Wabash in this part of the drawing. The image is a perspective illustration. Individual stems, their species, spacing and the ends of each file remain uncertain.

[The same guide, pp. 231–232](https://archive.org/details/randmcnallycosbi00lawr/page/231/mode/1up) describes the drive south from the Auditorium, passing the station at Twelfth and turning toward Prairie Avenue at Sixteenth. The drive continues in [the Prairie Avenue reconstruction](PRAIRIE-STREETS.md). [Picturesque Chicago, 1892, plate facing p. 199](https://archive.org/details/picturesquechica00baltiala/page/n220/mode/1up) shows light paving, a raised curb and short paths crossing the grass to the carriageway on nearby Prairie.

Two descriptions elsewhere in Chicago inform the materials. Rand McNally describes stone sidewalks and regularly spaced trees on [Washington Boulevard, p. 212](https://archive.org/details/randmcnallycosbi00lawr/page/212/mode/1up). Its account of [Ogden and Twelfth Street boulevards, p. 216](https://archive.org/details/randmcnallycosbi00lawr/page/216/mode/1up) describes a strip of lawn with white stone edging, trees and lamps west of Ashland. These are period comparisons. The paving material, lamp pattern and drainage details on the four modeled avenues remain estimates.

## Reconstruction and checks

The model places the curb 6 m from the registered avenue center and raises the walking surface 14 cm above terrain. The outer edges are 9 m from the center on State and Wabash and 12 m on Michigan, reduced to 9.6 m beside the Auditorium Extension. The renderer intersects the walks with each crossing at its registered angle and half-width. Where a side street ends at an avenue the opposite walk stays continuous. Michigan retains its existing centerline through all ten sections.

The pale flags, narrow joints, iron gratings, unlit lamp globes and transverse carriage walks are illustrative. The two detail levels share the positions of the 58 lamps, 127 seasonal elms and paths across the grass. The furniture leaves room near the Sixteenth Street railroad reservation. No specific lamp technology, operating state or tree inventory is claimed.

Run `node tools/test_south_walks_1893.mjs` from `chicago/4d`. The test loads the compiled downtown scene at both detail levels. It checks all 58 faces against the cross streets and building footprints, compares the rendered surfaces with the walker's floor, checks the lamp collision records and casts a ray under each trunk. Sixteen uninterrupted walks per level cover about 22.3 km, in both directions on both sides of all four avenues. This verifies passability in the model. The exact paving and access at individual property lines need further photographic evidence.
