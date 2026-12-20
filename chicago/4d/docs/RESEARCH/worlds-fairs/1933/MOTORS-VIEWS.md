# General Motors from the south

Look above the smaller doors beyond BUICK and FRIGIDAIRE. At this end of the showroom, the light wall between the tall blades continues well below the MOTORS sign. Below the canopy a second row of five windows lines up with those above. Compare the [earlier rendering](comparisons/guide-general-motors.jpg) with the [1933 Official Guide, printed page 51](https://archive.org/details/officialguideboo00centu/page/n58/mode/1up).

## What the daylight photograph shows

In the [2,059 × 3,136 scan](https://archive.org/download/officialguideboo00centu/page/n58.jpg), measure down the central bay at about column 1,115. The upper screen starts near row 2,430. The dark window begins around 2,475 and ends at the brow near 2,575. The pale section takes up about 31 percent of this height. The halftone and reflections make the edge uncertain by several pixels.

The earlier model glazed almost the entire upper screen. The revised south glazing extends from 7.35 to 11.82 m above grade, leaving about a third of the space below the 14.05 m trim solid. Six wider fins cast shadows across this upper wall. At either end, pale rectangular panels project beside the slots. The smaller windows below the brow keep their alignment.

Between FRIGIDAIRE and these doors a light, unlettered panel has a shaded left edge and a gently arched top in the photograph. The revised face curves over the display glass. Narrow uprights divide that glass, with a strong horizontal bar at the left end.

## Other views and liberties

- [The General Motors Building, A Century of Progress](https://calisphere.org/item/ark:/13030/kt967nc4nf/), dated 1933. Keystone-Mast Collection, UCR/California Museum of Photography, University of California at Riverside. This stereo pair shows an entrance with a single line of lettering and the tower directly behind. Its exact doorway and date within the season are unclear. For the south doors the two lines in the guide are better identified by the adjacent product names. The stereo pair is linked for comparison only.
- The [Official View Book illustration](https://archive.org/details/officialviewbook00cent/page/n38/mode/1up) shows a taller entrance near the middle of the showroom and a smaller entrance beyond the curved display bays. The perspective and color are interpretive. The identity of the center entrance, the grade change along the showrooms and the tower width in projection still need checking. See [the building study](GM.md) for the other views and fitted camera.

The 0.46 m fin width, 0.64 m fin projection and flanking panels are estimates from the dark gaps and highlights between bays. The depth and exact shape of the blank panel cannot be recovered from this one oblique view. Its shallow bow reaches 0.98 m within the existing 1.08 m canopy. Eleven divisions of the return glass and a transom across the first four approximate the visible rhythm. The metal finishes and glazing colors retain the existing palette. No changes to the footprint, north entrance, lettering or tower are implied by these estimates.

Run `node tools/test_motors_views_1933.mjs` for the full and light meshes. The test casts rays at both window rows, the wall above them, the fins, the flanking panels and the curved return. It also checks the north glazing and the ground footprint. For a closer inspection of the south doors, stand at E 2528, N −5418 m looking 12° east of north and 17° up.

## Behind the showroom glass (T-4446)

The guide calls the low wing a showroom of the current models (printed p. 223), and the night advertisement in the alternate guide (p. 4) shows its storefronts lit. No interior view or exhibit plan has been found, so everything behind the glass is reconstructed (L-1933-motor-showrooms-4446). Each of the eight bays from WINTON ENGINES to the blank bay is clear plate glass, drawn as one transparent surface shared with Chrysler, on a room 7.2 m deep: floor 0.5 m above the walk, ceiling at the glass head (6.55 m), pale walls, a dark skirting and rows of ceiling lights. The Cadillac–La Salle, Chevrolet, Oldsmobile and Buick bays each hold two cars on low round daises, angled toward the window with their bonnets meeting near its middle, in the paints the flat profiles had. The cars are the generic early-1930s sedan used for the fair's parking fields (`parkedCar`, approaches-1933.js), not models of the marques. At night the floor, daises and tops of the cars take the strong room light, the walls and the cars' sides a softer one, and the ceiling lights glow (NIGHT.md fixtures 4, 10 and 11). The WINTON ENGINES, TRUCKS and FRIGIDAIRE bays are lit and empty.

To look at the BUICK bay as the owner's phone did, stand at E 2492.4, N −5383.0 m facing 58°; the wider view is E 2487, N −5387 m facing 57°. `node tools/test_motors_views_1933.mjs` checks for clear glass, a lit back wall 7.2 m behind every bay and two cars in each car bay, all inside the hall's footprint.
