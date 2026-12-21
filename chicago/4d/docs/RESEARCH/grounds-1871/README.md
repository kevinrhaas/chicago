# Court House Square and the Water Works

T-4476 · Chicago, 8 October 1871

The Water Tower’s west walk now reaches its west flight. The pumping station’s shared path reaches its pavilion doorway. The Court House square has a new corner entrance at Clark and Randolph. These are site comparisons, with the buildings, enclosures, walks and trees in the same view. The buildings and lot boundaries did not move.

The [final comparison](#chicago-avenue-and-the-court-house-at-two-screen-sizes) includes the revised planting and the changes to the buildings in T-4473 and T-4474. The earlier studies below preserve the sequence of the gate and walk tests with their original cameras and trees.

## Court House Square

| Lovejoy & Foster, no. 22, 1870–71 | October 8 model before the corner repair |
|---|---|
| ![Clark and Randolph, Library of Congress stereo 1s12325](../../../data/sources/assets/landmarks_1871_t3688/loc_1s12325_court_house_left.jpg) | ![Court House with the full enclosure and trees](square.jpg) |

The [stereograph](../../../data/sources/loc_stereo_1s12325_court_house.json) shows a paved entrance between lamps, two tall trees beside it and the north steps beyond. The [existing camera](../../../data/reference_views/cook_county_court_house_1871/loc_1s12325.json) fits the building with a reported residual of about 26 px RMS in the 1600 px image. It does much worse on the fence.

* Read at the foot of the lamps, the opening occupies roughly x 835–1005. Projecting the model’s two inner pier edges into that same image gives x 1480–1569. The nearer wing and the north steps constrain the building. The model stairs project near x 1139, close to the visible flight. Shifting the gate roughly 34 m east along Randolph to fit this one picture would sever its alignment with the flight.
* In the earlier scene the Randolph opening is 5.60 m across, the Washington opening 5.50 m, and the Clark and LaSalle openings 6.00 m each. The north portico stands about 36.2 m behind the fence. Its 16 treads extend 6.08 m toward the 30 m paved approach. The ground record carries four walks. Eleven model trees stand on the Randolph lawn, eight on Washington. Their species, ages and exact positions are reconstructed. The two gate-side tree positions are about 19.5 m apart in the model. Their October crowns hide much more of the portico and cupola than the narrow trees on the card. The overhead view also shows grass between the gate and the flagged outer walk. The picture suggests paving there, but its course depends on locating the gate.
* The mismatch calls for a check on which opening the picture shows. The photograph does not measure the other three openings.

![Earlier approach, gate and tree line before the corner repair](square-gate.jpg)

### Which entrance is on the card?

The **Clark and Randolph corner** is the stronger reading. On the 1600 px Lovejoy & Foster image, follow the stone base from the left to the lamp near x 825. It comes closer to the viewer. Beyond the second lamp near x 1015 the fence recedes to the right. The change in direction explains why the photographed opening misses the model’s mid-block gate.

| Independent view | What to look for |
| --- | --- |
| [Carbutt, Sherman House, no. 52, 1861–71](../../../data/sources/assets/landmarks_1871_t3688/loc_1s12371_sherman_house_left.jpg) | At lower left the Clark railing runs toward the intersection. Two lanterns near x 595 and 640 stand at the turn into Randolph. A pale walk approaches the corner inside the fence. The railing hides part of its end. [The card’s date range](../../../data/sources/loc_stereo_1s12371_sherman_house.json) includes years before the new wings. |
| [Andreas, 1885, vol. 2, p. 65](../../../data/sources/assets/landmarks_1871_t3688/andreas_v2_p65_court_house_before_the_fire.jpg) | A pair of lamps brackets an opening at the turn from Washington to Clark, on the **southeast** corner. This is a useful parallel for the arrangement on the north, drawn after the fire. |

[Sanborn, 1868–69, sheet 9](../../../data/sources/sanborn_1868_9_chicago_insurance_map.json) shows a rounded outline around the earlier house. It gives no gate widths or tree positions. The cards support an entrance near the northeast corner. They cannot determine all four corners, rule out additional gates along the streets, or establish how far the two trees stood behind the lamps.

### Reconstructed northeast entrance

The Clark and Randolph railings now end 3.70 m short of their former meeting point. The pair of lamps moved from the north mid-block entrance to either side of the corner opening. The old mid-block entrances remain as reconstructions. A 3.2 m diagonal walk links the Clark Street paving to the walk along the north wing. Its course and width, the exact setback and the lamp locations are inferred from the site, with no claim of a surveyed fit. The change does not solve the difference between the trees in the photograph and the October model.

| Geometry check | Before | After |
| --- | --- | --- |
| Full, 1280 × 800 | ![Closed railings at Clark and Randolph](corner-full-before.jpg) | ![Corner entrance between the lamps](corner-full-after.jpg) |
| Light, 390 × 780 | ![Closed corner in the Light mesh](corner-light-before.jpg) | ![Open corner in the Light mesh](corner-light-after.jpg) |

The paired perspective views use the assembled Court House, enclosure, flag walks and sidewalk meshes. Each pair holds the eye at E 580, N −253, 19 m above grade and aims at E 560, N −278, 1 m above grade, with a focal length of 1020 px for Full and 485 px for Light. The software pass omits shader foliage, uses a flat lawn colour and simplifies lighting. It checks the approach geometry. It does not certify the browser view or visitor movement.

For a closer view of the opening, these orthographic inspections isolate the master fence and lamp triangles over simplified ground. [Full before](gate-full-before.jpg) · [Full after](gate-full-after.jpg) · [Light before](gate-light-before.jpg) · [Light after](gate-light-after.jpg).

Run `python3 docs/RESEARCH/grounds-1871/corner.py` from `chicago/4d` with Shapely 2. The diagonal walk overlaps the Clark sidewalk by 1.01 m² and the front walk by 0.61 m². Its edges clear the masonry by 0.67 m, the lamp axes by 0.43 m and the nearest tree axis by 1.02 m. The two photographs justify the corner opening, but the exact camera depth and tree placement remain unresolved.

**Camera limit.** With the existing building camera the new lamps project to x 491 and 592, still far from the photograph’s x 825 and 1015. A second fit to seven building points and both lamp bases reduces lamp error from 385.9 to 23.4 px RMS. It increases the error on those seven building points from 39.2 to 56.5 px RMS. That comparison uses its own controls, which differ from the original 26 px fit. The building camera stays unchanged. Run `python3 docs/RESEARCH/grounds-1871/corner_fit.py` with NumPy and SciPy to compare the two solutions.

### Check against the other views

A [higher view reproduced by Chicagology](https://chicagology.com/wp-content/themes/revolution-20/PreFire/Courthouse7.jpg) shows the walk passing between two lamps at the turn of the iron fence. The paving heads diagonally into the square. The near wing stands left of the cupola and the stair is at the right end of the portico. That makes Clark and Randolph a plausible reading. The [caption](https://chicagology.com/prefire/prefire003/) dates the addition of the wings to 1870. It gives neither the camera location nor the exposure date. The disturbed ground and scattered materials cannot establish the condition of the lawn in October 1871. For repeat measurements use the 900 × 742 file with SHA-256 `8f17466fea1658184cc8e069138698641201baafb769220e0a0f16779b46adaf`.

Carbutt’s view looks back across that corner. The mid-block lamps project entirely outside his card at the existing hotel camera. A fresh fit to the five hotel corners and both posts leaves 22.8 px RMS on the hotel and 5.5 px on the posts. The hotel camera on its own gives 22.7 px and 152.2 px. The refit changes the inferred viewing distance substantially. This supports the entrance on the corner while leaving its precise setback uncertain.

| Source | Lamp axes on the image, x in pixels | Old pair | Corner pair |
|---|---:|---:|---:|
| Lovejoy & Foster, 1600 px wide | 825, 1015 | 1445, 1558 | 491, 592 |
| Carbutt, 1600 px wide | 595, 640 | −683, −570 | 466, 491 |
| Higher view, 900 px wide | 560, 670 | 989, 1049 | 411, 488 |

The first two rows hold the published cameras. The third uses a new fit to the building alone. The model pair is 4.24 m apart measured between the axes of the posts. None of the three cameras determines that distance uniquely.

### Why the fit depends on the wings

The [Tribune description of 25 January 1853](../../../data/sources/chicago_tribune_1853_01_25_court_house.json) and *Chicago Illustrated* of April 1866, [transcribed on the same page](https://chicagology.com/prefire/prefire003/), describe a 100 ft square centre and two 32 × 60 ft side projections. The old house spanned **164 ft** east to west. [Sanborn’s sheet 9](../../../data/sources/sanborn_1868_9_chicago_insurance_map.json) shows both projections beside the compass rose. The [1868 notice](../../../data/sources/chicago_evening_post_1868_court_house_wings.json) gives a proposed 80 × 130 ft wing. The [February 1870 account](../../../data/sources/chicago_tribune_1870_02_24_court_house_wings.json) describes a 52 × 53 ft Tax Collector’s office and a 53 × 55 ft County Clerk’s office. Those are room dimensions. Neither article settles how far the additions overlapped the earlier projections.

The model places the new wings against the 100 ft centre. As a test only, keep the exterior extremities at 89.24 m overall, allow the older projections to remain between the wings and try exposed fronts of 56 and 58 ft. Those two values explore the effect of plausible exterior widths around the rooms. Neither is a historical measurement. All three plans use the same corner, gate and lamps. The test alters only coordinates used in the calculation.

| Plan tested | Lovejoy & Foster, building / lamps | Higher view, building / lamps | Andreas, fixed camera / refitted camera |
|---|---:|---:|---:|
| Existing fronts | 67.9 / 25.7 | 41.1 / 9.2 | 42.1 / 42.1 |
| 164 ft span, 56 ft fronts | 32.7 / 16.9 | 13.7 / 5.7 | 60.3 / 36.2 |
| 164 ft span, 58 ft fronts | 32.4 / 18.6 | 14.2 / 5.8 | 64.0 / 34.7 |

The table gives RMS pixels per point on each image. The first two views fit the building and lamps together. The final column checks the ten points on Andreas’s engraving with the original camera and then with a new fit at the same 1.6 m eye height. The longer span improves both northern fits but worsens the southern comparison at its published camera. A useful independent check comes from fitting the higher view to **the building alone**. With the 56 ft trial the lamp axes project to 561 and 660, near the observed 560 and 670. Lovejoy & Foster’s card still misses the same lamps at 779 and 923 on a building-only fit. Its joint fits reach the imposed 4 m eye-height limit in both trials, another reason to treat their camera heights cautiously.

Run `python3 docs/RESEARCH/grounds-1871/site_fit.py` from `chicago/4d` with NumPy and SciPy. It uses the October sidecars, with the former lamp coordinates from `a45c420c17`. Each post contributes a point at the ground and one at its cap. The Lovejoy & Foster calculation uses twelve building controls. It reads the far wing’s lit front as beginning near x 1326 where the dark side wall turns. The first study above used x 1180 and seven building points. It also read the lamps near the top of the base at y 1360. Here the ground contact is read near y 1385. The trees, fence and people obscure those edges. The two studies use different controls, so their scores cannot be compared directly.

**Still open.** The three views support the diagonal entrance. The exact opening width, fence setback and placement of the October trees remain uncertain. Moving the gate to suit the original building-only camera would contradict the turn visible in the other views. The Court House and both reference cameras remain unchanged. At the comparison base `a45c420c17`, the two published image records refer to an older master mesh. The camera comparisons here do not validate those records. A measured plan of the completed wings could distinguish the alternative readings.

### Earlier gate study before revising the trees

| View | Before | After |
|---|---|---|
| Published Lovejoy & Foster camera, Full | ![Corner closed at the published camera](published-before.jpg) | ![The opening appears left of the photographed axis](published-after.jpg) |
| Lovejoy & Foster joint fit, Full | ![Unbroken corner at the new fit](joint-full-before.jpg) | ![Paired lamps below the cupola](joint-full-after.jpg) |
| Lovejoy & Foster joint fit, Light | ![Earlier fence in the phone view](joint-light-before.jpg) | ![Corner in the phone view](joint-light-after.jpg) |
| Higher view joint fit, Full | ![The original corner seen from above](early-before.jpg) | ![The diagonal across the lawn at the same angle](early-after.jpg) |

These software views use the existing building, the master square meshes, the flag walks and the street surfaces. They omit shader foliage, use a flat grade and simplify lighting. Use them to compare the opening and the building in one projection. The earlier browser view at the top of this page shows how the October canopies obscure the steps.

| Camera | East, north, eye above grade (m) | Heading | Size (px) | Focal length, horizon (px) |
|---|---|---:|---:|---:|
| Published | [Building record](../../../data/reference_views/cook_county_court_house_1871/loc_1s12325.json), scaled by ½ | 209.32° | 800 × 796 | 1492.85, 630.90 |
| Lovejoy & Foster joint | 604.56, −231.67, 2.99 | 221.50° | 800 × 796 | 1097.925, 631.725 |
| Same eye, Light | 604.56, −231.67, 2.99 | 221.50° | 390 × 780 | 724.6305, 541.9385 |
| Higher view joint | 599.79, −241.18, 8.07 | 220.38° | 900 × 742 | 1194.98, 468.82 |

All keep the principal point centred horizontally. The two alternative cameras use the building and gate as modelled now. Applying each unchanged to the previous square isolates the effect of opening the corner. Fitting a camera to the lamps cannot verify their spacing independently.

## From Chicago Avenue

| C. R. Clark, about 1869, NBY 1382 | Reconstructed sightline |
|---|---|
| ![Newberry Library stereo half as distributed](clark-nby-1382.jpg) | ![Tower and station in their October 8 positions](clark.jpg) |

The [Newberry photograph](../../../data/sources/newberry_clark_c1869_water_works.json) shows open graded earth, a pale street walk, blocks near the kerb, steps, and a few young or pollarded trees. It gives little depth information on individual paths. The planted appearance of the [1866–67 design](../../../data/sources/chm_kurz_1866_chicago_water_works_lithograph.json) and the [later lawn about 1890](../../../data/sources/chm_ichi_05902_water_tower_1890.json) cannot date the paving or planting on October 8.

**Orientation is inferred.** The distributed print puts the tower on the right. Looking northeast from south of Chicago Avenue places it on the left. A level perspective fit of 14 tower and pumping station controls at 1200 × 1350 px gave 20.6 px RMS with a left-right reversal and 32.4 px from the north without reversal. The western doorway and the three visible base turrets favor the southern solution. For comparison the render above is flipped horizontally to match the distributed print. This does not prove how the negative was printed. No survey controls were shifted. The stack and pavilion still miss by about 27 and 31 px respectively. The foreground crown covers part of the stack. The station door remains visible just left of the trunk. Clark’s trees are smaller. The stereo lens, observer position and exact 1871 tree locations are uncertain.

![Street-height model view north across Chicago Avenue](avenue.jpg)

The two structures’ origins and bearings come from the 1871 sidecars. The shaft centre and engine hall centre are **67.35 m apart**. The facing door axes are 50.67 m apart, with the station entrance 9.97 m north of the tower’s east door. Perpendicular to the southern kerbs, the tower’s south door is 32.75 m back and the engine hall’s southwest corner about 27.62 m back. These distances describe the model. The print alone cannot establish them.

| P. B. Greene, late 1871, after the fire | Intact buildings from the same point west of the tower |
|---|---|
| ![Greene’s view from west of the tower](../../../data/sources/assets/landmarks_1871_t3689/loc_1s12375_water_tower_left.jpg) | ![Tower, works, setbacks and railings in the same frame](greene.jpg) |

Use [Greene 1s12375](../../../data/sources/loc_stereo_1s12375_water_tower.json) for overlap, the west kerb and the stack beside the shaft. [Greene 1s12374](../../../data/sources/assets/landmarks_1871_t3689/loc_1s12374_water_works_left.jpg) shows a low stone base and close, cross-braced iron panels. The model’s sparse posts and plain top rail omit that ironwork. Gates behind the tower and the widths of the openings cannot be read reliably. The burned roof, makeshift shelters and bare post-fire surroundings do not belong in the pre-fire reconstruction.

## Earlier study of the foreground planting

The original 800 px Court House browser view places the cupola axis at x 403 and the north stair at 570. Tree axes `court_house_square.05` and `.10` overlap near x 455 and 449 in front of the portico. Tree `.04` stands at x 555, close to the stair. Their broad October crowns differ from the two narrow trees beside the entrance on the stereo card.

In the mirrored 1000 px Clark comparison, `tree.00411` stands at x 458, the doorway at 429, and the stack at 341. The browser diagnostic selects trees within 93 m of the Water Works site centre. It leaves out `tree.00412`, which would project at x 603. Run `python3 docs/RESEARCH/grounds-1871/sightlines.py` to check these columns. They locate trunks only. A full street render needs to include the foreground outside this radius before judging crown clearance.

## Walk corrections

| Approach | Clear opening | Before | After |
|---|---:|---|---|
| Tower, Chicago Avenue | 3.20 m | Stopped 0.17 m from south door | Reaches the south door within 0.01 m |
| Tower, west side | 3.20 m | Joined the south path, 14.71 m from foot of west steps | Ends 0.05 m inside the bottom tread |
| Station, Chicago Avenue | 3.20 m | Stopped 1.46 m from pavilion | Reaches 0.05 m inside doorway |
| Station, two Pine Street gates | 2.40 m each | Joined the shared station approach | Both still meet it |

The walk centre lines start opposite the five model openings. Widths, lines between gates and doors and the number of dressed blocks are reconstructed under L-1871-water-works-ground-3870. The tower’s west tread comes from seven steps at 0.32 m in the generator. The south side has a pointed doorway but no modeled flight. This work does not add stairs that the angled photograph cannot resolve.

| Same view | Before | After |
|---|---|---|
| Tower · Full · 1280 × 800 | ![Full tower before](tower-full-before.jpg) | ![Full tower after](tower-full-after.jpg) |
| Station · Full · 1280 × 800 | ![Full station before](pump-full-before.jpg) | ![Full station after](pump-full-after.jpg) |
| Tower · Light · 390 × 780 | ![Light tower before](tower-light-before.jpg) | ![Light tower after](tower-light-after.jpg) |
| Station · Light · 390 × 780 | ![Light station before](pump-light-before.jpg) | ![Light station after](pump-light-after.jpg) |

## Reproduce the earlier study

Run from `chicago/4d` with Node, Playwright and Chromium. The camera fits use Python, NumPy and SciPy. The walk clearance check uses Shapely 2. The browser diagnostic loads the six dated meshes from the scene sidecars. Chromium produced the five overall views and the Full tower pair. The timed browser run ended partway through the route details. The other six Water Works images and the paired square views use software rasterization of the assembled geometry. That pass omits the shader foliage, full lighting and terrain outside the yards. The command below repeats the Water Works poses in Chromium and can differ in shading and background. It renders the square overview with the current enclosure. It writes a fresh set to a temporary directory. It uses the site’s actual landmark polygons, street and grounds trees, walks, kerbs and Water Works dress on a shared 3.2 m grade with daylight. It omits terrain undulations, surrounding blocks, traffic, fire effects and the full street base. The close views change only the flag paths between captures. Phone dimensions use the Light meshes and Light surface detail. The diagnostics do not certify a full walk through the application.

```sh
study=docs/RESEARCH/grounds-1871
node "$study/measure.mjs"
python "$study/fit.py"
python "$study/corner.py"
python "$study/corner_fit.py"
python "$study/site_fit.py"
python "$study/sightlines.py"
before=$(mktemp --suffix=.js)
git show a45c420c17:chicago/4d/renderers/web/js/street-surfaces-1871.js > "$before"
replay=$(mktemp -d)
BEFORE_SURFACES="$before" node "$study/review.mjs" "$replay"
rm "$before"
```

Clark’s stereo half is public domain. [Wikimedia Commons copy](https://commons.wikimedia.org/wiki/File:Chicago_pre-fire,_Water_Works_(NBY_1382).jpg), source SHA-256 `103fa9360bc9c6bee95a1d7851fcbc8f0c1dc8d746457a8f114f1a1c3f28bb7b`, reduced from 3200 × 3600 to 1200 × 1350 for this comparison.


## Chicago Avenue and the Court House at two screen sizes

### The trees at Clark and Randolph

In the 1600 px Lovejoy & Foster image, two narrow trees stand on either side of the entrance, roughly at x 830 and 1030. The rise of about 390 px at an estimated depth of 67–69 m with a 2196 px focal length suggests a height of about 12 m. In the joint fit the original pair of nearest trunks projected at roughly 650 and 1020. Moving tree `.08` from (86, 93.5) to (85, 101) in the square’s frame brings the first close to 820. Both `.08` and `.06` take the clear-stemmed form with a nominal height of 12 m. All 19 trees remain.

The next conspicuous tree along Randolph, near x 1416, appears about 410 px high. At an estimated 82 m that suggests 15 m. Tree `.04` now uses a nominal 16 m. There is no comparably tall tree in the gap between this tree and the corner pair. The model keeps `.05` as a smaller planting, about 5 m, to leave the roof visible. These are estimates tied to one approximate camera. The shorter tree in the gap, the species, the October crowns and the exact locations are reconstructed. Neither camera fixes the silhouette of the central building or resolves every trunk.

### Young trees on Chicago Avenue

C. R. Clark’s stereo half, Newberry NBY 1382 (`newberry_clark_c1869_water_works`), shows a few bare, young or pollarded trees before the Water Works. In the 1200 × 1350 copy the two clearest stems and heads rise about 105–120 px. The mirrored fit has a focal length of about 2836 px at that size. The two reconstructed planting places on Chicago Avenue project at depths of 80.4 m and 72.0 m. Multiplying the apparent height by depth and dividing by focal length gives roughly 3 m if the trees stood at those distances. Clark does not identify the individual planting places or species. The angle and the exact date of the exposure remain uncertain.

The first two planting places on `chicago_avenue_0051__2961_walk_-1` keep their positions, turns, variants and tree boxes. Use a young elm with a clear stem and narrow head at 0.15 of its 20 m middle height. The October foliage, choice of elm, and application of the photographic proportions to those two places are liberties. The two trees share a separate crown form so the citywide elm template retains its previous height range.

In the mirrored 1000 px comparison the two tree axes project at x 458 and 603. Their seeded heights are 2.56 m and 3.30 m. Projecting the Full and Light geometry puts their horizontal extents at x 440–482 and 583–626. Both clear the station stack at x 341. The mature tree at the right edge (`tree.00413`) still reaches the upper tower. A closer tree (`tree.06776`) reaches into the sky overhead. Neither is identified by Clark and neither has been changed.


The two trees are selected by walk and planting slot. Their positions stay fixed. The older street sample stopped short of the foreground canopy. These views include the street trees within 195 m of the Water Works centre, the trees within 95 m of Court House Square and the square’s 19 ground trees. The revised October model keeps the real street grades. These comparisons use a common level to see the approaches clearly. The skyline at the right of Clark’s image and the location of the nearer overhead branches remain uncertain.

The Court House pairs use the saved building camera, the joint camera from the building and the two lamps, and an overview of the repaired corner. The joint view of Lovejoy & Foster places the two axes at x 827 and 982 in the 1600 px card, compared with readings of about 825 and 1015. On the independent Sherman House card the two lamps fall at x 594 and 635, compared with readings of 595 and 640. The building-only camera still puts the north entrance and the corner lamps in disagreement. The joint fit improves the lamps at a cost to the roof fit. Keep both comparisons. There is too little evidence to change the length of the 1870 wings from the known dimensions of the 1853 building.

To repeat these WebGL checks, run `node docs/RESEARCH/grounds-1871/compare.mjs <out> after` here. Use the same script with the preceding tree checked out, the same output directory and the final argument `before` for the originals. The script loads each version’s building meshes, grounds, trees and street geometry.

| View | Full 1280 × 800 | Light 390 × 780 |
| --- | --- | --- |
| Clark and Randolph | [before](checks/corner-full-before.jpg) and [after](checks/corner-full-after.jpg) | [before](checks/corner-light-before.jpg) and [after](checks/corner-light-after.jpg) |
| Lovejoy & Foster building camera | [before](checks/loc-full-before.jpg) and [after](checks/loc-full-after.jpg) | [before](checks/loc-light-before.jpg) and [after](checks/loc-light-after.jpg) |
| Lovejoy & Foster joint fit | [before](checks/joint-full-before.jpg) and [after](checks/joint-full-after.jpg) | [before](checks/joint-light-before.jpg) and [after](checks/joint-light-after.jpg) |
| Clark from Chicago Avenue | [before](checks/clark-full-before.jpg) and [after](checks/clark-full-after.jpg) | [before](checks/clark-light-before.jpg) and [after](checks/clark-light-after.jpg) |
| Water Tower | [before](checks/tower-full-before.jpg) and [after](checks/tower-full-after.jpg) | [before](checks/tower-light-before.jpg) and [after](checks/tower-light-after.jpg) |
| Pumping station | [before](checks/pump-full-before.jpg) and [after](checks/pump-full-after.jpg) | [before](checks/pump-light-before.jpg) and [after](checks/pump-light-after.jpg) |
