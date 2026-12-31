# On the three lagoon bridges, July 1, 1933

For the updated model, see [Science Bridge shops on the upper plan](SHOPS-NEXT.md).

Follow the [North Bridge](BURNHAM.md#north-bridge) toward Adler, cross [Science Bridge and the Venetian Bridge](LAGOON.md#science-and-venetian-bridges), then look back along the water at each landing. The bridge axes, walking heights, public access and shop footprints are unchanged.

## What the views establish

* **North Bridge.** The [1933 Kaufmann & Fabry panorama](https://www.loc.gov/resource/pan.6a27910/) places the low crossing against the island. Near each end the metal strip now folds over the last plank, and a sleeve ties the terminal rail post into the toe board. The three spans share an inferred timber construction. The panorama cannot establish individual fittings.
* **Science Bridge.** [Keystone’s view from the Court of the Hall of Science](https://calisphere.org/item/ark:/13030/kt8489p94c/) shows the light edge over a close row of uprights and braces. The [view from the tower](https://calisphere.org/item/ark:/13030/kt3g5012xd/) shows the open crossing. Leave the bank path across the west apron clear. There the ground slopes away from the edge and the new timber closes the gap between the stringers. At all three crossings the longitudinal braces in Full now bear against the piles. Previously the inner face stood 22 mm clear of a main pile. That gap is a measurement in the model.
* **Venetian Bridge.** The [approach photograph](https://calisphere.org/item/ark:/13030/kt2b69p5km/) shows a continuous projecting strip above the shaded shopfronts. The [1933 Official Guide, printed pages 123–124](https://archive.org/details/officialguideboo00centu/page/123/mode/1up) gives 19 feet per frontage and describes glass show windows. Stand at a bend to see the door set back between piers and the displays behind their metal frames. The reflective backing of the case gives the impression of glass. The shelf and goods are solid. There is no transparent sheet in front of them.

The guide names drug, gift, candy and men’s furnishing businesses on the plaza and bridge together. The bottles, boxes, folded stock and their placement are conjectural. These rows remain separate from the curved shop terrace mentioned at Science Bridge. The [Twenty-third Street postcard](https://calisphere.org/item/ed29dd6fb3b84c830beea7bb4737adf8/) suggests grouped lamps along the open edge. The flared glass, dark mounts, raised centre light, lamp spacing and application to the other crossings are estimates. The illustration alone cannot date the arch to July 1. The arch remains omitted.

The three stereographs above are from the Keystone-Mast Collection, UCR/California Museum of Photography, University of California at Riverside.

## A taffy maker and a florist on the Venetian Bridge (T-4660)

The [Official Guide, printed page 188](https://archive.org/details/officialguideboo00centu/page/n199/mode/1up) lists Harvey P. Spencer’s store for manufacturing, displaying and selling taffy and the Simpson Flower Shop. Both entries specify the Twenty-third Street Bridge. In contrast, the [tour on printed page 217](https://archive.org/details/officialguideboo00centu/page/n230/mode/1up) describes passing Maxwell House coffee and Mayflower doughnuts **after** crossing to the mainland. It does not assign that business to a bridge window.

Walk from the mainland toward Northerly Island. On the right, just past the first bend, look for shallow candy trays and a striped batch on the workbench. The next counter holds cut flowers in pails. Both openings look into recessed work spaces with a clear aisle behind the counter. The public walk and shop barriers keep their previous outlines. Neither interior is a public route.

The two trades are documented for the season. Their particular bays and adjacency are reconstructed. This straight stretch accommodates both work spaces without crossing a bend. No lease order, sign text, prices, personnel or July 1 opening hours are asserted. The hatch dimensions, furniture, cartons, pails, flowers, candy colors, wrappers and handling of the batch are estimates. A lease plan or a closer photograph could settle the positions and fittings.

## Checks

From the 4D source directory run the following.

```sh
node tools/test_bridge_detail_1933.mjs
node tools/test_hall_of_science_1933.mjs
```

The first check probes the two ends of each bridge and the recessed display fronts, checks both service openings and their merchandise, verifies the lamp surfaces and compares the walking geometry in Light and Full. In Full it also checks brace contact on the straight span. The second walks and routes all three crossings both ways with the actual heightfield. It checks the rails, the shop barrier, and the transition to paved land.


## Where the walk meets the deck (T-4435)

The round-4 audit saw a dark seam or step where the paving meets the Science and Venetian bridges. The walks lie 82 mm over the levelled grade; the deck stood 130 mm over the higher of its two ends, a 48 mm step, and more at the Hall of Science end where the ground is 50 mm lower. The deck now stands 90 mm over the higher end, and each end has a 0.75 m threshold of deck boards sloping down to the walk (north-bridge-1933.js).

## People, not poles (T-4635)

The [view from the tower](https://calisphere.org/item/ark:/13030/kt3g5012xd/) shows Science Bridge packed from rail to rail, and the [view from the Court of the Hall of Science](https://calisphere.org/item/ark:/13030/kt8489p94c/) shows its rail lined with people. No flag or flag mast can be seen on the bridge in either, so none is drawn.
