# Café de la Marine

The building follows the long rectangle of Union News mark c. The short elevation faces the crossing from the Woman’s Building. On the lagoon side a second entrance opens onto the same timber terrace. The stairs at both doors and the dining area under the striped awnings are accessible. The west doors are closed. From the south terrace you can see the dining room, grand stair and upper gallery through a timber gate. The walk ends at this gate.

## Evidence and interpretation

- [Official Views, plate 46](https://www.gutenberg.org/files/22847/22847-h/images/046.jpg) looks east from the Woman’s Building. The two near pyramidal roofs have another pair behind them. A pointed central dormer rises between round turrets. Both levels have striped shades, and a tall chimney appears at the left. The bridge lands in front of the café.
- [Official Views, plate 48](https://www.gutenberg.org/files/22847/22847-h/images/048.jpg) looks back west across the lattice bridge. The approach turns between trees with a broad open space at the near end.
- [Official Views, plate 52](https://www.gutenberg.org/files/22847/22847-h/images/052.jpg) resolves the separate square roofs, repeated little panels and brackets, pointed drum trim, eaves, double gallery, cross rails, striped shades, peaked corner canopy and steps. A row of compact trees and low bank planting separate the dining platform from the water. The photograph gives no reason to extend a new pier into the lagoon.
- [Flinn’s Official Guide, page 165](https://archive.org/details/officialguidetow00flin/page/165/mode/1up) describes a café serving sea fish to encourage visitors to eat it.
- [Rand McNally, *A Week at the Fair*, p. 167](https://archive.org/download/weekatfairillust00unse/page/167.jpg) describes three stories, four round towers, four square towers, plaster and shingles. The dining rooms could open onto the veranda. The south entrance faced the grand stair and a balcony overlooked the main floor.

## Interpreting the Marine Café

The two pairs of conical roofs on the galleries account for all four round towers in the guide. A small point farther back in plate 52 was previously interpreted as a fifth tower. Its identity is uncertain. The four taller pyramids retain an estimated 20.12 m height to the finials.

Rand McNally gives 100 by 130 feet (30.48 by 39.62 m). The Union News trace is approximately 21.87 by 38.11 m. Scaling both axes to the guide’s dimensions about the traced center places about 6.0 m of the Tea house walk and 5.7 m of the West Fisheries approach inside the building. These distances measure the centerlines in `north-walks.json` before allowing for the widths of the paths. The trace, bridge landing and connecting walks stay in place pending a more precise site plan. Neither the extent included in the published dimensions nor the depth of the service wing is certain.

The platform rises 0.48 m above grade in three 0.16 m steps. The number of steps, gate, fittings, furniture, balcony depth, rear openings, ventilators, planting and colors are estimates. The wind-driven flag uses 44 stars in Full detail.

## Polish Café

The illustration at the foot of [p. 167](https://archive.org/download/weekatfairillust00unse/page/167.jpg) shows the Polish Café. The label below the engraving distinguishes it from the nearby Marine Café described above. [Page 168](https://archive.org/download/weekatfairillust00unse/page/168.jpg) locates it at the northeast corner of Fisheries, consistent with Union News mark bb.

A hipped roof with pennants shelters two arcaded galleries. The balcony projects over the central doors and curves around the end entrance. The reconstruction faces the long gallery toward the mapped [Polish Café approach](APPROACHES.md). The orientation, 9 m roof ridge, bay count, paint, pennant colors and treatment of the unseen sides are interpretations. The guide does not establish the precise decoration on July 1. The two outer entrances lead onto a continuous covered walk around the recessed room.

## Verification

Run `node tools/test_marine_cafe_1893.mjs` against the compiled 1893 scene. Both detail levels check picking, roof and balcony profiles, a sight line from the south gate to the stair, the round trip from the bridge through the Marine Café terrace and the walk between the Polish Café entrances. `node tools/test_fair_approaches_1893.mjs` checks the parade approach in the surrounding district.
