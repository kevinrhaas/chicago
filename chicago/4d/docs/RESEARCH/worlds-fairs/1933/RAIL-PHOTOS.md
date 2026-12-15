# 1933 rail photographs

The Illinois Central tracks outside the fair and the visitor exhibits south of Travel and Transport were separate groups of tracks. Keep the two networks distinct. The April plan and the photographs support the display platforms, but the guide gives conflicting orders for the trains.

## Route and skyline

1. **[Harry Koss panorama, 1933](https://www.loc.gov/pictures/item/2007663371/)**, `loc-koss-north-1933`. The Library of Congress records Koss as copyright claimant, deposit J 14198, October 30, 1933, digital ID ds.05672. The source is the [19,742 × 3,018 scan on Commons](https://commons.wikimedia.org/wiki/File:Panorama_of_A_Century_of_Progress_Exposition,_Chicago,_1933.jpg). The app detail uses x 75, y 171, width 5,790, height 2,620. In the original, 12th Street is at about x 500, y 1,420. The more prominent near crossing marked 18th Street is at x 1,235, y 1,950. Separate the light, spreading 12th Street approaches from the thin 18th Street span on open, cross-braced supports. Beyond the near span, pale ramps and stairs descend toward low station shelters. Dark steel portals and long wires cross the passenger tracks. Cars stand in close parallel rows in the intervening lot, with aisles and a tall light-colored sign. Place the stepped downtown towers toward the left behind the 12th Street crossing. The dense skyline is localized to the north and northwest. The image offers little evidence for extending such towers along the whole west side of the fair.
2. **[Kaufmann & Fabry, W-2124, 1933](https://www.loc.gov/pictures/item/2007663370/)**, `loc-kaufmann-23rd-1933`. Library of Congress, pan.6a27910, deposit J 14318, December 1, 1933. The app detail uses x 1,760, y 180, width 2,040, height 455 of the 3,988 × 705 TIFF. At the 23rd Street entrance a vehicle viaduct crosses diagonally above the rail fan. Note the matching horizontal parapets, long low edge wall of alternating light and dark rectangles, narrow strip of roadway, embankment, and the break for the entrance. This camera looks toward the lake. The panorama supports the outline of a grade separation but supplies no absolute deck heights.

## Trains and platforms

3. **[Chicago Aerial Survey Co., NBY 2791](https://commons.wikimedia.org/wiki/File:Aerial_View_of_the_Century_of_Progress_International_Exposition,_Chicago_(NBY_2791).jpg)**, `nby-2791`. Newberry Library, CB&Q A-5-3, box 88, folder 4013. Northward view over the South Entrance. The full 3,600 × 2,287 photo shows the skyline, both Sky Ride towers, two dark parallel platform roofs, the tracks converging south toward one lead and a branch curving east. For the display, inspect x 85, y 1,104, width 1,480, height 788. The southern wall of the attached gallery carries light TRAVEL AND TRANSPORT BUILDING lettering. The drum has a radial grille above a stepped entrance canopy and a dark vertical marker with two light tips. The separate open tower east of the display sits within its own motor exhibit. Avoid attaching it to the platform.
4. **[The Royal Scot and the Burlington, NBY 2768](https://commons.wikimedia.org/wiki/File:The_Royal_Scot,_The_Burlington,_Century_of_Progress_International_Exposition,_Chicago_(NBY_2768).jpg)**, `nby-2768`. Newberry Library, CB&Q A-5-3, box 88, folder 4011. The photographer is unidentified. In this 3,600 × 2,829 photograph the Royal Scot stands on the left and Burlington No. 3000 on the right. A light thin-edged canopy spans the stairs and platform, with a cross-braced end column and a diamond-mesh sign extending beyond the roof. Above each name is a distinct emblem. The central stairs rise toward the passenger cars. The outer left boarding deck has a low guardrail and cross-braced supports. Sign, car and paint colors remain uncertain in monochrome.

The [1933 guide, printed pages 49–50](https://archive.org/details/officialguideboo00centu/page/n56/mode/2up), puts Burlington on one side of the Royal Scot, Baltimore & Ohio on the other, and the Mexican presidential cars next. The [same book, pp. 220–221](https://archive.org/details/officialguideboo00centu/page/n233/mode/2up), lists the tracks west to east as Burlington (f), B&O (g), Royal Scot (h), Mexican train (i) and Delaware & Hudson (k). This would put B&O between the two locomotives that share a sign in the photograph. Prefer the paired display visible in NBY 2768. Placing it at the north end of the western canopy, with Burlington on the west, is an inference. Neither the insurance sheet nor the aerial resolves the precise positions of the engines or the direction of the sign.

### Sanborn measurements

[April 1933 Sanborn, image 5](https://www.loc.gov/resource/g4104cm.g017901933/?sp=5), original 6,342 × 7,605 pixels. Under TRAVEL & TRANSPORT TRACKS five pairs of lines flank two narrow dashed yellow strips. The aerial confirms long covered platforms. For the measurements below, add the registration offset (25,368, 63) to the image 5 pixels and apply the affine transform in `data/traces/century_progress_1933/registration.json`. Coordinates are local east, north in metres. Read the center of each short end. The native-resolution detail begins at image pixel (630, 6190).

| Approximate axis | Image 5 north to south (px) | Model north to south (m) | Length | Bearing |
|---|---|---|---:|---:|
| East canopy | (738, 6339) to (1839, 6294) | (2544.91, −5827.09) to (2592.77, −5988.04) | 167.92 m | 163.4° |
| West canopy | (743, 6429) to (1842, 6382) | (2531.80, −5831.20) to (2579.88, −5991.78) | 167.63 m | 163.3° |

The center marks span about 1,100 pixels at 0.15238639 m per pixel. Use about 168 m for each run and 4.3–4.9 m for the roof widths (28–32 pixels), with roughly 14 m between canopy axes. The tabulated decimals reproduce the transform. A few pixels of line weight and skew alone can shift an endpoint by half a metre. The 1.49 m fit at the north end of the fair does not propagate as an accuracy estimate here. The 31st Street comparison in SOUTH.md differs by about 45 m from the extrapolated modern street line. Respect local alignment to the Travel and Transport footprint and avoid extrapolating track clearances or railway connections from this plate.

At the time of the source check, the base renderer `southern-landmarks-1933.js` built a drum, two wings, a high bay and a link. The south district had a separate `rail_display_toilets` record. The existing `rail_yards` groups ran farther west and did not supply these five tracks or either visitor canopy. The new exhibit work is a separate addition.

## Camera checks

These bearings are measured clockwise from north. Pitches are positive upward. Elevated cameras are for model comparison. Their views cannot be reproduced at ordinary walking height.

| Reference | E, N (m) | Eye above grade | Bearing | Pitch | Vertical field of view |
|---|---|---:|---:|---:|---:|
| Koss, 12th and 18th Street detail | 1659, −3705 | about 53 m | 7° | −4° | 18° |
| NBY 2791, full aerial within the scene boundary | 3014, −7110 | about 134 m | 346° | −5.2° | 14.6° |
| NBY 2768, western platform hypothesis | 2536.60, −5812.40 | 1.68 m | 192.86° | 7.74° | 33.93° |

The Koss position comes from a cylindrical horizontal fit to the Field Museum, Shedd, both Sky Ride towers, Lama Temple and Hall of Science tower. The camera height is a rough estimate from the horizon and west Sky Ride tower. The comparison frames a portion of the panorama. The aerial fit uses both Sky Ride towers, the South Entrance, and Travel and Transport. A free fit of several points places the camera beyond the terrain's southern limit. The bounded fit leaves visible disagreement, especially at General Motors and the western gallery, up to about 80 pixels horizontally on a 1,500-pixel preview. Use these for broad alignment only. The locomotive estimate fits 13 image correspondences for a canopy 4.77 m above grade and train centers about 9.3 m apart. Those dimensions are model assumptions. Check the fit against the finished geometry before using a visitor camera.

## Rights and dates

For each LOC panorama, the Library of Congress reports no known restrictions on publication and no renewal found in Copyright Office records. For the two Newberry prints, the [NBY 2768](https://commons.wikimedia.org/wiki/Special:PermanentLink/1050922508) and [NBY 2791](https://commons.wikimedia.org/wiki/Special:PermanentLink/1051915364) file pages identify US public domain status under PD-US-not renewed. These are file-specific assessments. No independent renewal search or worldwide clearance is claimed. The [Newberry policy](https://www.newberry.org/rights-and-reproductions) permits lawful reuse without library licensing fees. Both Newberry records give 1933–34. Only the two panoramas have unambiguous 1933 deposits. None of these sources fixes the precise conditions on July 1.

## Entrance to the Burlington exhibit

* [Newberry 2837](https://kevinrhaas.github.io/chicago-images/fair-1933/files/nby-2837.jpg) shows both locomotives. Look for the round number plate on the smaller engine, the flared stack and the divided stair to the right.
* [Newberry 2851](https://kevinrhaas.github.io/chicago-images/fair-1933/files/nby-2851.jpg) adds the mesh sign and the larger engine’s number board. The framing helps place the left edge of the shelter.

Both exposures are dated 1933–34. The [display study](RAIL-DISPLAY.md) gives the reconstructed positions, stair heights, camera estimates and limits of the comparison. [Image archive PR 25](https://github.com/kevinrhaas/chicago-images/pull/25) records the files, source attributions and checksums.
