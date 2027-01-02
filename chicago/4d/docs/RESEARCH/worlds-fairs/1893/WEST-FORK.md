# The west fork of the Midway in 1893

T-4464 in the [west fork review](https://github.com/kevinrhaas/chicago-evidence/tree/main/evidence/1893-fair-2026-12-20/audit) follows the view east to the wheel. The [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) puts the Vienna Café (41) in the central walk. The Kilauea panorama (10) stood to the northwest. The café is distinct from both Old Vienna (7) and the Vienna Restaurant and Natatorium (23). [Flinn, pp. 23–24](https://archive.org/details/officialguidetow00flin/page/23/mode/1up) lists them separately.

## Café

Look at the 1550 × 1030 region beginning at (1970, 2360) in the 4568 × 3631 scan of [Official Views 105](https://www.gutenberg.org/files/22847/22847-h/images/105.jpg). Read the positions below relative to this crop.

| Observed in the photograph | Reconstruction |
| --- | --- |
| Three broad shades span about x 205–950 with two seams near 453 and 701. The gallery floor is near y 620, street near 850, eave near 345 and peak near 135. | Three central canvas awnings with scalloped edges. Above grade the gallery floor is 3.84 m, eave 8.15 m and peak 11.45 m. The peak rise is about three gallery heights. |
| Five dark ovals sit below the sign and between patterned strips. The first line curves under the gable. | The two lines of raised letters read VIENNA CAFE and KOENIG & GREISSER. [Higinbotham, Appendix E, p. 478](https://archive.org/download/reportofpresiden00worluoft/page/478.jpg) gives the spelling in concession 81. The report alone does not identify the façade. |
| Two sloping rails flank the central ground entrance. The right roof lantern appears near x 1340. Trees hide much of the opposite wing. | [A Week at the Fair, p. 234](https://archive.org/download/weekatfairillust00unse/page/234.jpg) shows stairs leading toward one another, open corner structures and a gallery with railings. The guide distinguishes meals below and refreshments above. Each modeled stair has 24 risers of 0.16 m. The central landing opens into the west gallery. |

The corner lanterns, decorative timbers, stair proportions and roof colors are estimates. Ground-floor window treatment under the stair, side and back walls, and the extent of glazing are inferred. The closed door marks the limit of this exterior reconstruction. The illustration suggests additional galleries and rear steps that the west photograph does not resolve. Flag patterns and the precise seasonal arrangement of the blinds are uncertain.

## Kilauea

At the left edge of the same photograph, the curved sign has fragments ending in WAII, CRATER and LAUEA and a depth claim. The readable ends, transcribed exhibit name and location inform the modeled lettering. The words and numerals are cut into separate strokes around the corner. The claim of 1,000 feet on the advertisement describes the exhibit’s subject.

[A Week at the Fair, p. 233](https://archive.org/download/weekatfairillust00unse/page/233.jpg) shows Ellen Rankin Copp’s figure of Pele with raised hands and describes a wooden sculpture finished in staff above the portal. The model uses 55 feet (16.764 m) as the height to the upper silhouette. This interpretation of the datum, the hair and drapery, the volcanic rock, central doorway, fan of stones and plaster colors are estimates. The partly obscured relief visible from the west is unresolved. The polygonal drum is about 35.7 m across in the trace against 140 ft (42.67 m) in the book. Retain the trace and approximately 18 m height until a plan reconciles the drum and entrance. No change to the walks, trees or booths is implied.

## Moved to the plates (T-4953)

Plate 105's camera, solved on the wheel, stood inside the old Kilauea plot. The drum now stands north-west of it, with the figure of Pele against its south side and no second drum. She is carved half out of rough lava rock, and the trees of plate 105 stand in front of her. The side turned away from the camera is made up. The Vienna Café fits plates 91 and 105 together: a gable with turned-out eaves over a dark central entrance, short stairs and corner roof lanterns. Plate 105 alone wants a front 38 m wide and plate 91 wants less, so the model takes 33 m. The white balustraded building beside the café, the shingled umbrella roof, the chimney and the covered timber trestle of the Ice Railway are read from plate 91. Kilauea's three flag poles are not modelled.

## Repeating the comparison

- Look east from E 3018, N −11105.5 toward the axle to inspect the three silhouettes together. For the café frontage stand at E 3077, N −11111.6, looking east. Compare Kilauea from E 3030, N −11115, facing about 56°. These are inspection views. The exact historic camera is uncertain.
- The measured distances from the café corners to the two [fork centerlines](MIDWAY.md) are at least 11.08 m north and 10.71 m south. Each exceeds the 8.382 m half-width of a 55 ft passage. This tests clearance from the café, independent of nearby street furniture.
- From the 4D directory run `node tools/test_west_fork_1893.mjs`. The check uses both detail levels, the actual terrain, the two concessions and the two fork lines. It walks both branches in both directions and climbs each café flight, visits the gallery, then descends the other. It checks every deck against its visible mesh, the two roof lanterns, wall and cloth geometry, site containment and the two passage widths.
