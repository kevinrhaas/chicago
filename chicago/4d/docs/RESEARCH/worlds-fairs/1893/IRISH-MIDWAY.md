# Two Irish concessions on the 1893 Midway

The [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) anchors the two lots. [Flinn’s Official Guide (1893)](https://archive.org/details/officialguidetow00flin/page/23/mode/1up), pp. 23 and 25, separates Mrs. Hart’s Donegal concession from Blarney. Both entrance photographs show signs for “Irish Village”. The reconstruction keeps both inscriptions.

## North side, Donegal, midway_37

[Laird & Lee, Glimpses of the World’s Fair (1893), leaf 188](https://archive.org/details/glimpsesofworldsf00lair/page/n188/mode/1up) shows the two round towers of the Drogheda gate, slit windows, flags, upper arch and lower passage. [Cameron, The World’s Fair (1893), p. 652](https://archive.org/details/worldsfairbeingp00will/page/652/mode/1up) describes the central garden, cottages along its sides, dye tubs on the left and a smaller Donegal Castle behind. [Shepp (1893), pp. 488–489](https://archive.org/details/sheppsworldsfair00shep_0/page/489/mode/1up) shows a two-storey thatched cottage, lattice porch, shield, curved welcome sign and cross. Its position within the court is inferred. The keep, round tower and broken hall wall are estimates.

In the lower centre of leaf 188, two small striped canopies stand in front of the gate. A dark opening is visible under the right canopy. The reconstruction uses hipped canvas roofs, open counters and solid bases. The timberwork, dimensions and interpretation as staffed booths are estimates. The towers sit 0.86 m deeper in the same lot to accommodate them. Their centres and the two arch spans share an axis. The counters leave a 3.28 m opening on the approach.

## South side, Blarney, midway_34

[Laird & Lee, leaf 165](https://archive.org/details/glimpsesofworldsf00lair/page/n165/mode/1up) shows the pointed arch, successive mouldings, corner turrets, parapet and hanging board. [Shepp, pp. 486–487](https://archive.org/details/sheppsworldsfair00shep_0/page/487/mode/1up) places the Cashel gateway before the Muckross cloister and the keep amid workshops. Its photograph shows the two signed gables, twin windows, projecting parapet, rooftop lettering and higher corner turret. [Cameron, p. 647](https://archive.org/details/worldsfairbeingp00will/page/647/mode/1up) reports a June dedication and describes the cottages. Their number and spacing here illustrate the range of buildings within the available lot.

Leaf 165 shows a wide band between the closely spaced inner orders and the thin projecting outer hood. The model carries three narrow orders down the jambs, with a 0.57 m broad field and a raised outer edge. The photograph also shows small projecting blocks below the flared turret crowns and crenellations around their caps. Profile depths and the count of blocks around the unseen sides are estimates.

The photographs document the fair in 1893. Their exact dates and the arrangement on July 1 remain uncertain. Colours, flag designs, paving, planting, booth locations and unseen faces are interpretations. No photograph is used as a texture.

## Verification

Run `node tools/test_irish_midway_1893.mjs` in the 4D project. Both detail levels retain the four plan outlines. Wall segments follow the ground solids inside them. The test walks through each arch, around the garden or keep and back, checks the paving at each threshold, tests three heights for visual obstructions including nearby stalls, and checks roof selection and wind attributes.

Approach Donegal from [3824, −11100] to [3824, −11086] in local east and north metres. Turn toward [3825.8, −11082] at the gate. A second approach runs straight from [3825.87, −11101] through the arch to [3825.74, −11061]. Approach Blarney from [4119, −11103] to [4119.21, −11154] through the middle cloister opening. Both routes are level. Building interiors and the castle roofs are outside these walking routes. Additional checks stop the walker against each counter, probe the serving openings and roofs, and measure the projection of the Cashel hood at the jamb and crown.
