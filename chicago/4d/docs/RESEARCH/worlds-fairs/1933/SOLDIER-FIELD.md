# Soldier Field from above and on foot

T-4707 · Chicago · July 1, 1933

| Before | Rebuilt |
| --- | --- |
| ![Diagonal breaks in the roof and seven broad terraces](stadium/original.jpg) | ![Continuous roof, bench rows, stair aisles, track and standing coaches](stadium/fixed.jpg) |

Both views use the Light renderer at 9:15 a.m., looking west-southwest from 67.67 m above ground, close to the reported 222 ft phone view. The camera looks from (1777, −2688) to (1660, −2713) in local east and north metres. These are scene renders with the interface and visitors hidden.

## A walk through the stadium

Enter from the open north end facing the bend. Follow the straight of the cinder track to either side and turn toward a pale aisle. Seven steps take you to the front walk. Continue up the aisle, turn along the crosswalk after row 18 or keep climbing to the upper promenade. The openings in the lower wall have recessed backs. They do not provide a route through the building.

![Track and west stand from the field](stadium/field.jpg)

![South curve, crosswalk, benches, lamps and east colonnade](stadium/stands.jpg)

The old long roof joined opposite corners in the wrong order. One triangle covered its neighbour and left a wedge of the pale beam visible. Both slopes now meet along the ridge. Each end has a separate transverse roof. The [outer wall study](MUSEUM-CAMPUS.md) explains the window bays and pediments.

## What the photographs support

* [Sanborn, April 1933, sheet 1](https://www.loc.gov/resource/g4104cm.g017901933/?sp=1) locates the two colonnades and three breaks at the field edge. The model retains the traced outlines and the 4, 40 and 70 ft levels. We treat the last as the cornice height.
* The [1932 aerial reproduced by the National Park Service](https://www.nps.gov/subjects/nationalhistoriclandmarks/images/grantparkstadium1.jpg) shows the dark banks divided by pale aisles and the oval within the long horseshoe. The [NPS history](https://www.nps.gov/subjects/nationalhistoriclandmarks/grant-park-stadium-soldier-field.htm) describes the two ranks of columns and dates the north headquarters to 1939. The view toward the Field Museum remains open.
* The [1933 Koss panorama](https://www.loc.gov/pictures/item/2007663371/) shows the south rim, frames above it, gallery silhouettes and coaches along the railway. The [balloon photograph](https://commons.wikimedia.org/wiki/File:Century_of_Progress_balloon-Chicago-1933.jpg) shows dark openings in the field wall and lighting above the stands.
* The [women’s national championships record](https://trackandfieldnews.com/sites-dates-of-the-national-womens-championships/) places an athletic meet here on June 30. The July 1 markings and temporary equipment are unknown. The model leaves the turf unmarked.

The 44 rows, 44 aisle flights, crosswalk level, seating finish, six light frames, lamp arrangement, roof color, mowing pattern and track section are estimates. A nominal quarter-mile lap and a 32.6 m inner radius set the two straights. No seating plan or measured track section has been located.

![Stadium, rail yard, Field Museum and exhibition frontage from the south](stadium/aerial.jpg)

## Beyond the stands

West of the drive, three groups of passenger coaches stand on [yard tracks](RAIL-PHOTOS.md). The number of coaches and individual sidings are inferred. East of the stadium the [Swedish hall and Czechoslovak café](INTERNATIONAL.md) now show the glass roof, metal divisions, stepped roofing, window reveals and curved coping. The Swedish roof follows the glass designation on Sanborn sheet 1. The Koss view gives the Czechoslovak upper window grid and pale edge above the café. The exact pane counts, roof pitches and joinery remain estimates.

![Swedish and Czechoslovak buildings seen looking toward the lagoon](stadium/pavilions.jpg)

## Repeating the checks

Run these from the 4d directory.

* `node tools/test_soldier_steps_1933.mjs` samples all 44 stair profiles, walks five representative routes up and down, crosses the stands, checks both galleries and casts rays onto the long roofs, pavilion roofs, turf and cinders. There is one stadium mesh in each tier, with 148,298 triangles in Full and 107,304 in Light. The walker uses 122 surfaces per tier, evaluating tread height within each strip. Automatic route planning does not use these variable-height stairs.
* `node tools/test_stadium_pavilions_1933.mjs` checks both neighboring exhibition buildings in each tier.
* `node tools/test_approaches_1933.mjs` checks the parked coaches against the rails and the drawing budgets.
