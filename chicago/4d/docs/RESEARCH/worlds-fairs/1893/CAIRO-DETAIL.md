# Street in Cairo shops, July 1, 1893

Turn east inside the entrance and look across the lane toward the south row. Two canvas shades carry the name RAPHAEL & BENYAKAR in Full. Number 50 hangs lower and farther into the street. Number 51 leaves more of the shop visible. A useful eye position is E 3296.1, N −11042.5, bearing 180°, looking up 8°.

## Reading the views

The [parade lantern slide attributed to C. D. Arnold](https://commons.wikimedia.org/wiki/File:Parade_down_Cairo_street_(lantern_slide_scan).jpg) shows the two shades at the left. In the 1,600 × 1,453 scan, look around x 100–780, y 539–859. The name sits between repeated numbers on both valances. A pale band interrupts the fine stripes on 50. The photograph shows the striped underside of 51 and tabs along both hems. Farther up, projecting wood bays rest on deep brackets. The previous model had identical pitched awnings at alternate openings, blank hems, flat counters and thin diagonal strips beneath the windows.

The [Chicago Tribune report of May 28 and plan](https://chicagology.com/columbiaexpo/fair048/) describe lower-floor shops on both sides of the street, bow windows and unpainted wood screens above, and plain plaster facing the Midway. The [procession view](https://chicagology.com/wp-content/themes/revolution-20/columbian2/picturesquechicagostreetofcairo.jpg) shows textile displays and the brackets in profile. [Library of Congress 2014645370](https://www.loc.gov/pictures/item/2014645370/) shows cloth over a low stall and striped canopy edges at the bend. The simplified model keeps the outer street wall and the four existing footprints.

## Evidence limits

The Tribune places the formal opening on May 27. Commons lists May 1 for the parade slide. The date of that exposure and the configuration of the shades on July 1 remain uncertain. The name, adjoining numbers and different awning profiles come from the slide. Placement on the south row near the bend is conjectural. The plan and photographs leave the exact stall positions unresolved.

The 44 shop bays are the renderer’s subdivisions of the two inner rows. Their number is not a historical count. The timber jambs, counter openings, draped and hanging textiles, colors, dimensions and lettering profiles are reconstructions. Broader striped canvas continues elsewhere. Light retains the different shade heights, tabbed hems, recessed openings and projecting counters. It omits the small type, textile displays and bracket detail. The displays, street and roofs share the existing material. No people, animals or temporary procession decorations were added.

## Checks

Run `node tools/test_cairo_detail_1893.mjs`. Both tiers keep every vertex inside the four registered parts, with the same footprints, four stair surfaces, and a single pickable district piece for the isolated site. The test checks the two valances, lettering relief, shop depth on both sides, and the clear return walk at grade from the Midway approach through the bend and along the lane. It turns east before the recorded survey line ends at the north wall. These checks use flat terrain.

| Site geometry | Before | After |
| --- | ---: | ---: |
| Full triangles | 34,354 | 37,672 |
| Light triangles | 11,388 | 12,568 |
