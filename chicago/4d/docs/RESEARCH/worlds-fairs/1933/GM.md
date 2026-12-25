# General Motors Building, 1933

[Morning view at 80°](details/buick-angle.jpg) · [The lettering in afternoon light](details/buick.jpg)

Albert Kahn’s showroom curved along Leif Eriksen Drive. The long assembly plant ran behind it on the lake side. The two ends of the showroom can be distinguished by the names above the glass. BUICK and FRIGIDAIRE lead to the south doors. WINTON ENGINES and TRUCKS are nearest the north doors.

## What the views establish

- [Official Guide, printed p. 51](https://archive.org/details/officialguideboo00centu/page/n58/mode/1up). The daytime view shows the end of OLDSMOBILE, widely spaced BUICK, tighter FRIGIDAIRE, a blank bay and two rows of heavy entrance capitals. Five dark openings repeat below the entrance canopy. Two breaks in the striped tower separate its base, long shaft and crown. The printed height is 177 feet. The model uses that figure to the roof and mounts the initials above it.
- [General Motors, “A Symbol of Progress,” alternate 1933 Official Guide, printed p. 4](https://archive.org/details/officialguideboo332cent/page/n9/mode/1up). This night advertisement shows a second GENERAL MOTORS sign at the left and the tower at the right. The storefronts read WINTON ENGINES, TRUCKS, CADILLAC and part of LA SALLE. The small light letters on the dark tower band appear to read BODY BY FISHER. The ad lists GMC Trucks in its lower margin. The letters preceding TRUCKS on the building are too indistinct to reproduce. The advertisement supplies evidence for the model only.
- [Official View Book, PDF p. 39](https://archive.org/details/officialviewbook00cent/page/n38/mode/1up). The illustration gives a fuller view of the curve, including the likely CHEVROLET sign before OLDSMOBILE. The exact order around the middle entrance is uncertain.
- [Chicago Aerial Survey Co., Newberry Library, NBY 2791](https://collections.carli.illinois.edu/cdm/singleitem/collection/nby_chicago/id/2791). Look above the railway exhibits toward the lake. Five tall slots and a wide canopy mark the south entry. Long windows flank the base of the tower. The catalogue dates the aerial to 1933–34, so the 1933 guide governs lettering and color.

## Roofs and finishes

[Sanborn, April 1933, image 4](https://www.loc.gov/resource/g4104cm.g017901933/?sp=4) places a 24-foot roof over the low wing, a 57-foot lobby beneath the 176-foot tower and a 40-foot metal roof over the assembly line. The plan calls out glass sidelights eight feet high along both long sides of that roof. The model keeps those roof levels below the tower and the same ground outline. The spacing of seams, tiers and ribs, the depths of the canopies and the division of the glazing into individual panes remain estimates.

[Official Guide, printed p. 223](https://archive.org/details/officialguideboo00centu/page/n236/mode/1up) gives a height of 36 feet with a 140-foot tower. The reconstruction puts the top of the showroom screens about 36 feet above grade, 12 feet above the low roof. The guide names gold, red, silver and black. The placement of these colors on ribs, edges and signs is an interpretation. The south photograph supplies letter proportions for GM, GENERAL MOTORS, BUICK and FRIGIDAIRE. The northern inscriptions use estimated proportions. Relief, rails, window frames, door hardware and the repetition of GM on the other faces of the crown are inferred.

## The tower (T-4634)

Two Keystone stereographs show the tower whole: [General Motors Building and Assembly Plant](https://calisphere.org/item/ark:/13030/kt18701232/) and [The General Motors Building](https://calisphere.org/item/ark:/13030/kt967nc4nf/). Neither is dated to a day. Read with the guide's page 51 they agree on these points.

- A lower block carries a tall core. Shoulders stand at the core's ends to about three quarters of its height (near 41 m by proportion).
- Pale ribs run up the core. On the broad faces a middle panel stands forward and stops near 45.6 m, below the head.
- The initials are nearly as wide as the core and stand on its edges.

The walls photograph much darker than the pale showroom screens beside them, so the earlier cream cannot be right. The Official View Book paints the shaft blue-green with lighter strips. The model follows that colour and tone. The View Book is a painting, so the exact shade is not settled.

## The main entrance (T-4634)

The same two stereographs show a large entrance under the tower that the model lacked. Six pale round-headed fins stand before tall dark glass, under a pale head and the words GENERAL MOTORS in one line. A canopy crosses below. The 57-foot lobby on the April 1933 Sanborn sheet ends exactly here, at the showroom front, and it had been hidden behind the CHEVROLET bay. Its west end now stands through that front.

The first view also gives the names beside it: PONTIAC on the left; on the right CHEVROLET, a tall pier and a name beginning with O. The model had no PONTIAC and set CHEVROLET where the entrance is. PONTIAC now follows LA SALLE, and CHEVROLET and OLDSMOBILE share the bay south of the entrance. Their letters are narrower than before.

The doors under the canopy, the canopy's depth, the fins' section and the glazing bars are estimates; trees and traffic hide the ground floor in both views. The entrance bay has no display cars. The liberty is L-1933-gm-tower-4634.

## Letter spacing along the curve

[Look across the BUICK bay from the street](details/buick.jpg). The photograph looks along the curve at an angle, so its letter spacing varies across a single word. Applying those gaps directly to the wall exaggerated the effect when the visitor looked south. Each name now sits midway between the inside edges of its piers. The gaps are equal within a word, measured between the visible edges of the raised letters. The narrow I keeps its own width. WINTON ENGINES and LA SALLE get an extra half letter height between words.

The model gives BUICK a clear panel 17.15 m across, 2.96 m clear at each end and 1.25 m between letters. These are reconstruction choices. The source does not specify measurements for the signs. Run `node tools/test_gm_signs_1933.mjs` to measure all eight names in the Full and Light meshes.

## Comparing the south approach

Use the 1,234 by 752 crop of the guide photograph in `guide-general-motors`. The model camera is at E 2492, N −5422.9 m, eye height 1.65 m, bearing 35.4°, pitch 20.7° and vertical field of view 44.7°. This is a fitted viewpoint. The photographer’s precise station is unknown.

The table compares the two ends of the horizontal midline of each sign box in pixels from the upper left. The earlier model used E 2438, N −5396 m, the same eye height, bearing 64°, pitch 17° and field of view 42°.

| Sign | Guide, estimated | Earlier projection | Revised projection |
| --- | --- | --- | --- |
| GM | (241, 60) to (341, 65) | (348, 66) to (486, 49) | (261, 48) to (360, 104) |
| BUICK | (148, 564) to (314, 565) | (144, 610) to (321, 608) | (107, 574) to (304, 558) |
| FRIGIDAIRE | (419, 565) to (649, 568) | (377, 607) to (643, 605) | (396, 557) to (602, 554) |
| GENERAL | (896, 374) to (1088, 382) | (887, 410) to (1077, 434) | (875, 341) to (1086, 407) |
| MOTORS | (900, 416) to (1084, 426) | (895, 463) to (1080, 482) | (885, 394) to (1092, 451) |

Centering BUICK moves the B farther left than it appears in the guide. The tower still looks wider in the model and the two entrance lines slope more sharply. The foreground garden, lamp positions, lobby silhouette and reflections in the display windows remain visibly different. The illustration and night view leave the exact entrance framing and upper inscriptions unresolved.
