# Street in Cairo shops, July 1, 1893

Turn east inside the entrance and look across the lane toward the south row. Two canvas shades carry the name RAPHAEL & BENYAKAR in Full. Number 50 hangs lower and farther into the street. Number 51 leaves more of the shop visible. A useful eye position is E 3296.1, N −11042.5, bearing 180°, looking up 8°.

## Reading the views

The [parade lantern slide attributed to C. D. Arnold](https://commons.wikimedia.org/wiki/File:Parade_down_Cairo_street_(lantern_slide_scan).jpg) shows the two shades at the left. In the 1,600 × 1,453 scan, look around x 100–780, y 539–859. The name sits between repeated numbers on both valances. A pale band interrupts the fine stripes on 50. The photograph shows the striped underside of 51 and tabs along both hems. Farther up, projecting wood bays rest on deep brackets. The previous model had identical pitched awnings at alternate openings, blank hems, flat counters and thin diagonal strips beneath the windows.

The [Chicago Tribune report of May 28 and plan](https://chicagology.com/columbiaexpo/fair048/) describe lower-floor shops on both sides of the street, bow windows and unpainted wood screens above, and plain plaster facing the Midway. The [procession view](https://chicagology.com/wp-content/themes/revolution-20/columbian2/picturesquechicagostreetofcairo.jpg) shows textile displays and the brackets in profile. [Library of Congress 2014645370](https://www.loc.gov/pictures/item/2014645370/) shows cloth over a low stall and striped canopy edges at the bend. The simplified model keeps the outer street wall and the four existing footprints.

## Evidence limits

The Tribune places the formal opening on May 27. Commons lists May 1 for the parade slide. The date of that exposure and the configuration of the shades on July 1 remain uncertain. The name, adjoining numbers and different awning profiles come from the slide. Placement on the south row near the bend is conjectural. The plan and photographs leave the exact stall positions unresolved.

The 44 shop bays are the renderer’s subdivisions of the two inner rows. Their number is not a historical count. The timber jambs, counter openings, draped and hanging textiles, colors, dimensions and lettering profiles are reconstructions. Broader striped canvas continues elsewhere. Light retains the different shade heights, tabbed hems, recessed openings and projecting counters. It omits the small type, textile displays and bracket detail. The displays, street and roofs share the existing material. No people, animals or temporary procession decorations were added.

## Matched to the photographs (T-4953)

The cameras, the plan and the differences are in `data/traces/fairgrounds/1893/landmark-views/street-in-cairo.json`.

* **Minaret** (`cairo-minaret-1893.js`). Every level and width is read off [Official Views plate 103](https://www.gutenberg.org/files/22847/22847-h/images/103.jpg) at one scale. It has a banded square base cut back to eight sides, an arched storey with balconies, two galleries on stalactite tiers, a drum of carved stars, an open lantern of eight columns and a pear-shaped crown. The scale keeps it inside its registered height; the true height is not known.
* **House fronts** (`cairo-fronts-1893.js`). The [view down the street](https://chicagology.com/wp-content/themes/revolution-20/columbian2/picturesquechicagostreetofcairo.jpg) gives the kinds of house: pale storeys carried out on dark timber, plain piers, tiled hoods with pierced edging on struts, tall lattice windows, deep screened bays and plank shutters folded back by the doors. Numbers 50 and 51 stay as the parade slide shows them. Which house stands where is made up, and so are the goods and colours.
* **Paving.** The same view shows small blocks in broken courses right up to the walls.
* **The plan follows the coloured map.** The [coloured plan of 1893](https://chicagology.com/wp-content/themes/revolution-20/columbian2/streetsofcairo1893map.jpg) and [plate 103](https://www.gutenberg.org/files/22847/22847-h/images/103.jpg) agree: one wedge-shaped plot, a bent street, the temple facing west, the mosque near the east end and a striped tent before the south-east gate. The model moved to that plan. House divisions, the courts and the west gate are estimates. The view down the street is solved on that plan. It shows the dark timber house on the right at the corner between the wedge and the mosque. It also puts the fronts of the near north houses 1.5 to 3.5 m south of the small plan's line, which the skyline of plate 103 supports.
* **North houses** (`cairo-north-1893.js`). Four houses are drawn one by one from the two photographs: a jettied house with a big bay and plank shutters, a pale house behind it, a narrow plain one, and the corner house with stepped corbels and a canopy on struts. Their depth, colours, hidden sides and goods are made up.
* **The east gate.** Plate 103 shows a wall with a board of photographs and the words CATALOGUE NUMBER 18, with a tree and a lamp post before it. The height and thickness of the wall and the pictures on the board are estimates.

## Checks

Run `node tools/test_cairo_detail_1893.mjs`. Both tiers keep every vertex inside the four registered parts, with the same footprints, four stair surfaces, and a single pickable district piece for the isolated site. The test checks the two valances, lettering relief, shop depth on both sides, and the clear return walk at grade from the Midway approach through the bend and along the lane. It turns east before the recorded survey line ends at the north wall. These checks use flat terrain.

| Site geometry | Before | After |
| --- | ---: | ---: |
| Full triangles | 34,354 | 105,728 |
| Light triangles | 11,388 | 18,720 |
