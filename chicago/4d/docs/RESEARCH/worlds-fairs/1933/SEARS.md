# Sears, Roebuck Building on the Avenue of Flags

Sears offered parcel checking, a telephone and telegraph service, a playground and advice on rooms and transport. Visitors could eat in a cafeteria or use a second lunchroom on the roof. The [Official Guide, p. 101](https://archive.org/details/officialguideboo00centu/page/n110/mode/1up) describes the windowless building, its ventilation plant, landscaped grounds and 150-foot tower. The [eating places on p. 133](https://archive.org/details/officialguideboo00centu/page/n144/mode/1up) include both lunchrooms.

## Comparing the views

The [guide photograph and reconstruction](PHOTOS.md#the-sears-roebuck-building) look north past the south end. The photograph places a young spreading tree in front of the tower and a low border beneath the circular end of the wing. Three dark horizontal blades project from the eaves. The illuminated side of the building makes the tower lettering hard to read. The guide shows a continuous pale approach to three tall door bays at the right. There are no clear stair nosings on that incline.

The [April 1933 Sanborn plan, image 1](https://www.loc.gov/resource/g4104cm.g017901933/?sp=1) shows the basement extensions, two circles at the ends of the wing, 20-foot and 32-foot roofs, a square 96-foot tower stage and a circle for the upper part of the tower. The registered plans and heights are unchanged. The model carries a low wall around the long roof and raises the rounded end parapets above it. The parapet heights, low curved caps, four small planted pots on the south terrace, finish of the pale basement wall and shape of the surrounding shrubs are estimates. The plan does not place the roof lunchroom on a particular wing.

The [two exterior views on Chicagology](https://chicagology.com/centuryprogress/1933fair15/) help distinguish the printed letters from the dark tower face. The view credited to Kaufmann & Fabry shows the dark panels, pale corner piers, round disk and small dome. Tall narrow SEARS capitals stand over ROEBUCK, AND and CO. Smaller script signs are visible in the shaded entrance. The model gives the tower letters projecting faces and dark sides and repeats a hand-drawn script on the three doorway returns. Spacing, stroke widths, hardware, colors, the obscured third script sign and the two unphotographed sides of the tower remain uncertain. The two reproductions served as visual checks only. Their digests agree with the existing [source entry](../../../../data/sources/chicagology_sears_1933.json).

## Visiting the entrance

The approach rises 0.80 m over 10 m, with a 0.02 m lip at the pavement, then crosses a 1.20 m landing. The three doors sit 1.92 m behind the facade. These dimensions reproduce a plausible incline. The photographs do not establish the full lengths or connections of the side ramps. The model keeps a single front approach clear of the planted strips. The long diagonal approach in the avenue view, the exact sightline through the trees and the planting visible beyond the right rail are still unresolved.

Walkers follow the slope continuously between the recorded sample heights. Raised coping and rails return along both edges of the landing. Visitors can reach any of the three closed doors and retrace the same route to the avenue. The roof and interior are inaccessible.

For an isolated comparison, place the camera 1.65 m above local ground. Use the guide photograph's 1.343 to 1 aspect ratio. These poses approximate the composition and do not identify the photographer's exact position.

| View | East (m) | North (m) | Bearing | Pitch | Vertical field of view |
| --- | ---: | ---: | ---: | ---: | ---: |
| South end and tower | 1949 | −2601 | 339.7° | 9.7° | 37.7° |
| Three entrance bays | 1951 | −2523 | 293° | 8.6° | 34° |

[Look south at the tower from the avenue](details/sears.jpg). The shaft has a single wall across each side. The pale corners, dark center and joints meet at their edges so that the light surfaces cannot show through at a distance. The geometry test casts 60 short rays in each graphics setting, including at a joint.

Run `node tools/test_sears_1933.mjs` from `4d/` to check both graphics settings against the registered terrain. The test checks 216 points on the incline, landing and recessed floors against the visible paving, walks and sprints through each bay and back, and checks both rail stops.

The sources for this comparison are `century_of_progress_1933_official_guide`, `sanborn_1933_century_progress` and `chicagology_sears_1933`. The earlier [district notes](BURNHAM.md#sears-roebuck-and-company) describe the first camera fit and the limits of the April plan.
