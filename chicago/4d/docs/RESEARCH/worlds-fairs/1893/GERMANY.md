# Germany Pavilion on the lagoon

This study covers the national pavilion in the north foreign group, `foreign_germany`. The German Village on the Midway is a different exhibit.

[Entrance](https://github.com/kevinrhaas/chicago-evidence/blob/main/evidence/1893-fair-2026-12-14/germany/entry.png?raw=true) · [Light](https://github.com/kevinrhaas/chicago-evidence/blob/main/evidence/1893-fair-2026-12-14/germany/light.png?raw=true) · [Camera aligned to plate 72](https://github.com/kevinrhaas/chicago-evidence/blob/main/evidence/1893-fair-2026-12-14/germany/plate-72.png?raw=true)

![Germany Pavilion with stepped entrance, bell tower and cross gables](https://github.com/kevinrhaas/chicago-evidence/blob/main/evidence/1893-fair-2026-12-14/germany/plate-72.png?raw=true)

These images show isolated geometry. They use a software rasterizer with synthetic lighting. They do not show the full scene, finished materials, visitor controls or other buildings.

## Reading the photographs

* [Official Views, plate 72](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_72) [(full photograph)](https://www.gutenberg.org/files/22847/22847-h/images/072.jpg) places Germany to the right of Spain. Follow the clock to the louvered belfry, statues, open lantern and bulbous cap. At right the two corner windows have different roofs. Look for the two dark diamonds over the gable window, the weathercock on the taller spire, the mast above the ridge, the chimney vents, light tiles in a diagonal pattern and the short row of ironwork on the ridge by the tower.
* [Flinn, Official Guide, p. 136](https://archive.org/details/officialguidetow00flin/page/136/mode/1up) shows the three arches, paired window levels, shields, four openings along the upper gallery and the projecting bay. This engraving helps reconstruct the lower floors hidden behind trees in plate 72.
* [Some Artists at the Fair, p. 66](https://www.gutenberg.org/files/61989/61989-h/images/ill_pg_066_lg.jpg) is a July sketch of the tower. The two inclined staffs carry cloth there, though they appear bare in plate 72. The three flags use the existing wind data. Black, white and red are inferred.
* The University of Chicago [Jackson Park photographs](https://photoarchive.lib.uchicago.edu/db.xqy?one=apf2-04510.xml) show the building across the lagoon. Some views are from after the fair. They help with the back roofline only.

## What remains uncertain

The pavilion retains the registered ground polygon, long axis and 49 m tower height. The actual collision edges follow the squared walls and the three door recesses. In the modeled local frame the clock tower shifts 3.55 m toward the entrance relative to the old upper proxy, putting the clock face against the gable. The relation to Spain in the photograph still needs a check against a surveyed plan. The roof heights, depth of the wings, wall and roof colors, heraldry, stair count, timber details and hidden elevations are interpretations. The rear openings are extrapolated. The clock hands are unresolved. The trees and street furniture visible in plate 72 are outside this building study. No interiors are included.

## Comparing the silhouette

The [camera record](https://github.com/kevinrhaas/chicago-evidence/blob/main/evidence/1893-fair-2026-12-14/germany/camera.json) describes a level, off-center view against 15 points on plate 72 at 3,584 pixels wide. The approximate root mean square discrepancy is 58.2 pixels. This helped bring the tower against the gable and distinguish the hipped roof behind the chimney from the projecting window bay. The oriels still appear closer together than in the photograph. Perspective affects the tower and the visible eaves differently. These landmarks helped tune the design and cannot independently validate it.

## Reproducing the walk


At east 4819.22 m and north −10861.75 m, face 326.86° and walk through the middle arch. The walk should rise by 1.05 m, stop in front of the closed door, then descend to plaza grade when you back out. Repeat from east 4816.01 m, north −10863.85 m and east 4822.44 m, north −10859.65 m. Each landing uses the same tread coordinates as the visible steps.

An isolated test used the existing walker, stair and deck code with the registered footprint on level terrain. In Full and Light, all three flights allowed seven steps up, a stop 0.34 m before the door, and a complete descent. Approaching from the rear stopped the walker 0.34 m short of the tower wall. All vertices were finite, all triangle areas positive after rounding the world coordinates to Float32 and all flag attachments within the wind system limits. The model contributes 11,579 triangles in Full and 5,490 in Light to the existing district batch (T-4576: the bulbous cap is turned on sixteen sides in Full). The screenshots of the isolated geometry use simplified colors and lighting. They do not test the app's actual shaders, live wind or surrounding ground.
