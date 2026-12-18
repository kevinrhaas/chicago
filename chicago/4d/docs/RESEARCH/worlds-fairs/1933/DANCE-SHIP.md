# The Dance Ship on the Midway, 1933

The [April 1933 Sanborn plan, image 3](https://www.loc.gov/resource/g4104cm.g017901933/?sp=3) places “The Dance Ship” between the miniature village and Fort Dearborn. The pointed end faces the street and the square end faces Lake Michigan. The label “From Plans” leaves the completed appearance uncertain. The [July engagement of Texas Guinan](#the-dance-ship-from-the-north) helps connect the two names used for this attraction.

![Bow and upper gallery from the drive](comparisons/ship.jpg)

## Why the name matters

The [Official Guide, p. 187](https://archive.org/details/officialguideboo00centu/page/n198/mode/1up) lists “Dance ship and two soda fountains” under Pirate Ship Company. [Page 123](https://archive.org/details/officialguideboo00centu/page/n134/mode/1up) describes a double-decked Pirate Ship with two dance floors and two orchestras on the lakeshore. The [Midway tour](https://archive.org/details/officialguideboo00centu/page/n231/mode/1up) lists both names separately. The two entries may refer to the same attraction. The place listing follows the plan name.

## Reading the plan

The six vertices of `dance_ship_1933` in `data/traces/fairgrounds/1933/lagoon.json` span pixels 4272–4440 across and 5728–6101 down on the Library of Congress scan. The trace simplifies the curved bow. The plan gives 14 feet for that section and 16 feet for the main floor. Two dashed strips marked 2 cross the full width. They occupy approximately 20–34% and 91–100% of the straight sides, measured from the square end. The open circles in those strips remain unidentified.

## The Dance Ship from the north

Look above the low village wall at the far left of [Newberry 417520](https://collections.carli.illinois.edu/digital/collection/nby_teich/id/417520). Two dark posts rise above a curved line of windows. A horizontal tie, crossed braces and a short drop between them show against the sky. Slender columns support a pale gallery edge below the windows. A similar pair appears just to the right of the tower in [the elevated Midway photograph](https://chicagology.com/centuryprogress/1933fair13/). Neither photograph provides an exact date or an unobstructed view of the whole building.

[The Billboard, June 24, p. 31](https://archive.org/details/sim_billboard_1933-06-24_45_25/page/n30/mode/1up) describes the ship as a dining and dancing concession with an open upper deck and an enclosed lower deck. It names Dance Ship, Inc. as the operator and Jonas Perlberg as one of the managers. [“Guinan at Dance Ship,” July 1, p. 17](https://archive.org/details/sim_billboard_1933-07-01_45_26/page/n16/mode/1up) announces Texas Guinan’s engagement there. Schlitz Schooner was a proposed name. [“Texas Guinan Crew Opens at Chi Fair,” July 8, p. 17](https://archive.org/details/sim_billboard_1933-07-08_45_27/page/n16/mode/1up), datelined July 1, reports that Guinan opened at the Pirate Ship and credits Perlberg with the decorations. This makes it likely that the two names referred to one concession.

The last article describes a circular bar in the bow, lights strung from a high mast and a banner reading “Texas Guinan and her Pirate Crew.” Its account of alterations makes the exact appearance on July 1 uncertain. The model leaves out the banner, overhead light strings and interiors. The photographs do not identify the function of the paired posts or establish the position of the high mast.

The six traced hull vertices and the 14- and 16-foot deck heights follow the [April Sanborn plan, image 3](https://www.loc.gov/resource/g4104cm.g017901933/?sp=3). The long stretch of dance floor remains open to the sky. The rounded bridge, paneled wall behind the colonnade, low bow edging and upper rail are reconstructions. The bridge roof is estimated at 11.25 m. Placing the two upright centers 3.23 m apart along the ship’s centerline with tops at 13.90 m fits the closer photograph. The canopy falls about 0.90 m toward the bow. The panel spacing, dark return at the end of the gallery, pigment choices and small hanging lights are interpretations of the limited detail in the photograph. Full detail adds pendant lights, window surrounds, trim, rail supports and collars. Both modes keep the same footprint and selection.

## Comparison notes

The [southward camera](https://collections.carli.illinois.edu/digital/collection/nby_teich/id/417520) uses E 2212.08 m, N −4397.66 m, an eye 1.75 m above the walk, bearing 167.79°, pitch −3.08° and a 22.54° vertical field of view. Coordinates below are pixels from the upper left of the 816 × 512 image. The model is projected without the village so all of the bow is visible during the check.

| Detail | Approximate print position | Model |
| --- | --- | --- |
| Top of aft post | (36, 7) | (36, 7) |
| Top of forward post | (85, 7) | (85, 7) |
| Top tie | (60, 14) | (60, 14) |
| Brace crossing | (61, 30) | (61, 30) |
| Near edge of bridge cap | (1, 34) | (1, 34) |
| Center of bridge cap in crop | (60, 39) | (60, 39) |
| Bridge cap beside fore post | (85, 48) | (85, 46) |
| Outer tip of gallery fascia | (134, 115) | (134, 110) |

A second projection uses the ride comparison camera at E 2143.96 m, N −4311.63 m, eye 15.47 m, bearing 129.99°, pitch −10.93° and 34.56° vertical field of view. In the 902 × 596 elevated photograph, the likely post tops lie near (754, 131) and (768, 131). The model projects them at (735, 121) and (751, 121). Their apparent spacing agrees within about two pixels. Their absolute position in that more distant view is roughly 18 pixels left and 10 pixels high. The closer view sets the fit.
