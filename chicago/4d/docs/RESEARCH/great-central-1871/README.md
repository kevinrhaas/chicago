# Great Central Depot on 8 October 1871

T-4478 · South front, passenger house and Illinois Central approach

## What changed

The [Corlies stereograph and corrected shed](../photo-match/great_central_depot_1871/loc_stereo_1s01449-side-by-side.jpg) show a fourth, much smaller arch between the middle and east train portals. That pier was previously solid. In the photograph the dark opening is about 25 × 55 pixels at x ≈ 890. Its fitted centre is about 7 pixels left of that, within the original camera fit’s residuals of up to 32 pixels. The 1.6 × 3.5 m dimensions and 34.1 m centre from the west end follow the scale of the screen. A through passage is inferred. The photograph does not establish whether a door closed it. The repair keeps the three train openings, their six track centres at the wall and the catalogued camera in place.

## What passes through

[measure.py](measure.py) reads the October sidecars and railway centrelines in the shed’s own frame. Distances below are metres from the screen’s west end. Both masters have the same conservative clearances. The test combines the maximum stock width and height into a single 3.0 × 4.6 m envelope above the rail head. It checks the lowest bounding box of any triangle above each envelope through the 1.2 m wall plus 0.4 m on each face. It allows for the range of track offsets within a full coach length of the opening. This is a clearance check at the entrance. It does not simulate simultaneous switch movements.

| Portal | Tracks from west to east | Track centres | Minimum spare height |
| --- | --- | --- | --- |
| West | `ic_main_w`, `ic_shed_2` | 5.41, 11.41 | 1.30 |
| Middle | `ic_shed_3`, `ic_shed_4` | 22.31, 28.31 | 3.55 |
| East | `ic_shed_5`, `ic_shed_6` | 39.11, 45.11 | 1.30 |

At yard grade, ballast is at 3.224 m, 24 mm above the 3.20 m ground. Tie tops and the base of each iron rail coincide at 3.249 m. The rail head sits at 3.349 m. The 120 mm drawn tie therefore extends 95 mm into the ballast. This is the support model in `railway.js`, where the rail rests on ties at intervals and a strip of daylight between ties is expected.

## Yard and passenger frontage

The [catalogued camera](../../../data/reference_views/great_central_depot_1871/loc_stereo_1s01449.json) was fitted to a single wall plane. Its eye at (−4.25, −99.53) m in the shed frame lies inside the reconstructed coal stage’s footprint, x = −11.96 to +3.29 and y = −102.15 to −65.49 m. A gap beside the platform gives a partial view, but the posts hide the repaired opening. The water tank also covers the west portal. Neither the stereograph nor the later engravings locate these two yard structures. Both remain where the 1871 model put them.

The [second inspection camera](yard-camera.json) keeps the 1,700 px focal length, principal point, level horizon and 2.5 m eye height. It fits the three portal crowns while keeping the eye west of the approaching main and the west pavilion visible around the tank. The fit minimizes the sum of squared horizontal and vertical offsets. The two active constraints were 2 m from the nearest track axis and 0.25 m of horizontal clearance past the tank footprint on the ray to the pavilion’s southwest corner. These are inspection margins. Rounding the solution to centimetres, the eye is at (22.45, −107.06) m, heading 0.37° east of the shed’s north axis. The nearest track is 2.005 m away. The view to the front passes the tank by 0.240 m perpendicular to the ray and the coal stage by 7.221 m. The second pose does not establish where Corlies stood.

| Point | Photograph, px | Catalogued pose offset, px | Yard pose offset, px |
|---|---|---|---|
| West crown | 453, 355 | +18, −6 | +13, +3 |
| Middle crown | 749, 355 | −1, −10 | −15, −7 |
| East crown | 1001, 379 | +2, −20 | +1, −21 |
| Small arch, held out of fit | 890, 459 | −7, −4 | −16, −4 |

The three crowns now appear together in the assembled view, along with the passenger house, the track fan, cars, signals and platforms. The middle and east portals leave the narrow arch visible. The model shows cinders and grass tufts where Corlies shows timber flooring. The train positions, skyline behind the pavilion and foreground hut still differ. A comparison across eight years cannot date those changes.

The [1863 Corlies image](../../../data/sources/loc_stereo_1s01449_corlies_ic_depot_1863.json) predates the scene by eight years. It shows switches, an open diamond target, plank surfacing, cars across the arches and a light switchman’s hut. The 1871 placement of that hut is reconstructed. Its centre is outside the right edge of the catalogued camera. Under that calibration, moving it to the photograph’s approximate sill centre (752, 542 px) would place it only 1.45 m from the second track, within a coach’s half-width. Changing the estimated row by four pixels gives 0.54–2.46 m. Even the upper estimate leaves less than half the current hut width plus half a coach. Fitting the period yard requires resolving the track layout and hut together.

The passenger house begins 22 m north of the front and runs 88 m. Its southwest corner is 30 m west of the shed. With the house 14 m deep this leaves a 16 m carriage way between the main wall planes. The east front faces the shed, with three round-headed doors in a 22-bay wall. The four storeys and the sign above those doors are the model’s interpretation of [Davis’s pre-fire city view](../../../data/sources/davis_harpers_1871_birds_eye_view.json), key 2. The [engraving captioned 1868](../../../data/sources/assets/landmarks_1871_t4166/andreas_1885_v2_p128_great_central_depot_1868.jpg), published by Andreas in 1885, shows a spired tower behind the west pavilion. These distant drawings support the arrangement. Neither gives a reliable camera or survey for a separate passenger elevation, window count, precise tower height or sign colours.

The frontage and lettering views show a square tower, peaked roof, arched upper opening and the full GREAT CENTRAL DEPOT sign on the east façade. The omnibus and cabs stand clear of the doors. Since T-4531 they are the town's own vehicles, not boxes: a Parmelee omnibus and three hacks from the horse-railway layer (`stands` in `data/transport/horse_railways_1871.json`, written by `tools/lay_horse_railways_1871.py`), each with spoked wheels, its cabin and windows, a pair in harness and a driver's box. They stand 3 m out from the passenger house's east wall, between its doors at y = 18.3, 46.0 and 69.7 m, and leave the lane from about 18 m out to the shed wall at 30 m open. Their place, number and order are reconstructed (L-1871-depot-stands-4531).

| View | Desktop before | Desktop after | Phone before | Phone after |
|---|---|---|---|---|
| Carriage way, looking north | ![lane full before](views/stands-lane-full-before.jpg) | ![lane full after](views/stands-lane-full-after.jpg) | ![lane light before](views/stands-lane-light-before.jpg) | ![lane light after](views/stands-lane-light-after.jpg) |
| The recorded frontage | ![frontage full before](views/stands-frontage-full-before.jpg) | ![frontage full after](views/stands-frontage-full-after.jpg) | ![frontage light before](views/stands-frontage-light-before.jpg) | ![frontage light after](views/stands-frontage-light-after.jpg) |

## Shore and approach

The [1870 plan reading](../../../data/context/1871/plan.json) distinguishes the lagoon’s east bank, rail line and lake edge. At N −1000 their mapped eastings are approximately 1278, 1294 and 1339 m. The two main tracks are at E 1291.78 and 1296.38. In the 1871 reconstruction the open basin connects under the tracks to the lake. The timber crib breakwater stands separately east of them. The lagoon’s original northern limit is adjusted for the fill described in the plan record, with a cut at N −560 and the rounded basin head beyond it. At N −1000 and −700 the heightfield is −3.00 m at both tracks and the rail heads are at 3.499 m. At N −400 those figures are +3.20 m and 3.349 m. The horizontal map fit has 18.67 m RMS error, so those model coordinates do not establish survey accuracy.

[Carbutt’s breakwater stereograph](https://tile.loc.gov/storage-services/service/pnp/stereo/1s40000/1s47000/1s47900/1s47908v.jpg) shows open, braced pile bents crossing water in front of Michigan Avenue. The four piles per bent, 4.6 m spacing and 0.32 m diameters are reconstructed. [Andreas](../../../data/sources/andreas_1885_v2_great_central_depot_1868_plate.json) shows the train crossing in front of the depot and the timber edge of the fill.

The renderer instantiated 2,164 deck piles in the sampled rectangle E 1250–1350 and N −1800 to −600, including the two crossovers. Every shaft crossed water level, with at least 0.599 m of embedment below the sampled bed. The highest pile top reached 2.579 m. This checks contact against the modeled field. The profile below water is reconstructed.

### Two crossings south of the shed

The independent main tracks crossed without switches near N −572 and −422. At N −505 their signed separation had reached −1.63 m. Moving the west main’s two bend points west by 5.9 and 4.5 m in [the Illinois Central specification](../../../data/railway/1871_spec.json) keeps the west main on the west side all the way to the shed. These are reconstructed bends. The survey cannot establish individual track centres within the 18.67 m uncertainty of the map fit.

Between N −680 and −321 the closest points on the two centrelines are now 3.641 m apart. From N −580 to −354 the test samples coach centres every 0.25 m along each line. It uses the same two truck positions as the [train renderer](../../../renderers/web/js/trains-1871.js), 22 percent in from either end. On each sample the test measures the rectangular coach body against every sampled position on the other line. The smallest gap was 0.608 m. That is a measurement of nominal body clearance on the reconstructed bends. It excludes sway and the operation of individual switches.

Shifting the west main made room for six additional static cars at the beginning of siding `ic_east_3` under a rule that checked only scheduled services. Three would foul the adjacent east main. The [train specification](../../../data/transport/trains_1871_spec.json) now reserves the normal 4.6 m between centres at this turnout, even without scheduled traffic on the through track. The nearest parked body clears the sampled eastern coaches by 3.401 m. All 413 original stationary cars, 260 trips and 47 switches remain. All six tracks retain the clearances above.

## Reproduce

Run from `chicago/4d` with the project’s Python, NumPy, Shapely 2, Playwright and Chromium. Set `baseline` to a separate copy of `chicago/4d` at `a45c420c17dcd69f0c88228ee88542856e2d384a`. Both passes use the same renderer. Its second argument selects the earlier station and passenger masters, terrain, water, sidecars, landmarks, trains and railway. Omit that argument for the current scene alone.

```sh
python3 generators/landmark_1871_emit.py --only great_central_depot_1871 --check
node tools/image_gate.mjs --structure great_central_depot_1871
python3 tools/lay_railways_1871.py --check
python3 tools/lay_trains_1871.py --check
python3 docs/RESEARCH/great-central-1871/measure.py
node docs/RESEARCH/great-central-1871/assemble.mjs /tmp/great-central "$baseline"
```

The focused assembly places the shed and passenger masters using the sidecars, together with the renderer’s native Illinois Central railway, depot grounds, nearby landmark masses, train layer at 15:00 and pre-fire terrain and water meshes. It uses plain terrain materials and overcast light for inspection. It excludes the surrounding city, other railways, pedestrians and weather. The 1,400 × 966 desktop image uses the solved Corlies camera. The 390 × 844 phone framing uses the Light building masters at the same horizontal angle and extends the vertical field. The remaining layers are shared. Neither the simulated timetable nor a particular consist is eyewitness evidence for 8 October.

The files prefixed `original-pose-` show the catalogued camera. `before-desktop.jpg`, `after-desktop.jpg`, `before-phone.jpg` and `after-phone.jpg` use the clear yard camera. Each `approach-` pair shows the main lines at the shore from the same overhead position. The four remaining views inspect the passenger frontage, lettering, trestle and breakwater.

## Paired views

| View | Desktop before | Desktop after | Phone before | Phone after |
|---|---|---|---|---|
| Catalogued camera | [before](views/original-pose-before-desktop.jpg) | [after](views/original-pose-after-desktop.jpg) | [before](views/original-pose-before-phone.jpg) | [after](views/original-pose-after-phone.jpg) |
| Yard camera | [before](views/before-desktop.jpg) | [after](views/after-desktop.jpg) | [before](views/before-phone.jpg) | [after](views/after-phone.jpg) |
| Lake approach | [before](views/approach-before-desktop.jpg) | [after](views/approach-after-desktop.jpg) | [before](views/approach-before-phone.jpg) | [after](views/approach-after-phone.jpg) |

The [passenger frontage](views/frontage.jpg) and [roof letters](views/lettering.jpg) show the waiting house separately. The [trestle](views/trestle.jpg) and [breakwater](views/breakwater.jpg) show the two timber structures at water level. Changes in the reconstructed bends also change spacing of some trackside grass tufts. Grass appears among a few ties, another difference from the photographed floor.
