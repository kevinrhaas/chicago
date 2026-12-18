# The exhibit houses from the front walk

For the updated model, see [Common Brick and Armco-Ferro in their first season](HOMES-NEXT.md).

T-4334 covers nine of the eleven guide houses and the nearby Cypress Lodge. The [model home study](MODEL-HOMES.md) identifies the plots and the limits of the Sanborn outlines. Florida and the House of Tomorrow have separate models.

## Evidence at the entrance

The primary source is the [1933 Official Guide, p. 72](https://archive.org/details/officialguideboo00centu/page/n81/mode/1up), PDF leaf 82 of the University of Illinois copy, registered as `century_of_progress_1933_official_guide`. The plate shows the relative widths of openings, light and dark framing, and the shade under the roofs. [Pages 67–71](https://archive.org/details/officialguideboo00centu/page/n76/mode/1up) describe the materials and rooms. The following comparisons use the [numbered group plan](https://archive.org/details/officialguideboo00centu/page/n238/mode/1up) on printed page 225.

In the Common Brick photograph, planting frames both sides of the path toward the recessed front door. Follow the paired borders from the low shrubs toward the taller plants at their outer ends. The guide also shows grouped planting in front of Armco-Ferro, Design for Living and Stransteel. The heights, counts and spacing in these four plots are estimates.

| Guide key and site | Detail to compare from the walk | Reconstruction limits |
| --- | --- | --- |
| 2 · W. & J. Sloane, probable | Narrow openings and deep curtains. The text describes a furnished living room and dining bay. | Both the association with the “House of Today” photograph and the location of the furnishings are tentative. |
| 6 · Armco-Ferro | Dark frames grouped in the pale enamel wall. | The guide names the furniture supplier. The table and shade illustrate a furnished display. |
| 7 · Common Brick | Look beneath the two projecting balconies in the Kaufmann & Fabry picture. A wide dark group of lights spans the middle of the recessed ground floor. | The individual bars, pulls and precise division of the opening are estimated. |
| 8 · Good Housekeeping–Stransteel | Tall, separated windows below the terrace. | The photo suggests the rhythm of the openings. The rail and sill heights are estimates. |
| 9 · Lumber Industries | Narrow paired lights below the pitched roof. Look obliquely for the wood lining behind the frames. | Grunsfeld’s wood paneling is described in the guide. The thickness and timber colors are conjectural. |
| 10 · Design for Living | A wide bank partly sheltered by the porch. Moore’s library study opened onto the porch. | The shelves suggest the use of the room. Their placement and contents are conjectural. |
| 12 · General Houses | Grouped sash below the thin canopy in the “All Steel House” photo. | The image does not establish the complete ground plan. The provisional placement is unchanged. |
| 13 · Rostone | A group of three tall panes beside the entry below the broad parapet. | The break between the door and the side light is inferred. |
| 15 · Cypress Lodge, probable | Wood jambs, dark reveals and divided lights under a projecting gable. | The guide describes the extensive use of cypress. The door panels and sash are estimates. |
| 17 · Masonite | The text describes a French door centered in dining bay windows. The plate shows a pale frame in a wide dark band. | The two leaves, exact pane count, curtains, dining table, chair backs and lamp are reconstructed. |

These are exterior exhibits in the July 1 scene. The guide gives no installation dates for the individual furnishings. Neither the photographs nor the model establish which rooms were accessible that day. The front doors remain closed. The short interior views use recessed opaque glass behind the frames and objects. They give parallax from the walk and stop short of a full room plan.

## Repeat the checks

From `chicago/4d`, run `node tools/test_guide_homes_1933.mjs`. In Light and Full, the test measures the opening returns, sills, door glass, pulls and thresholds on the rendered triangles. It checks which house each ray selects, the distinction between glass and metal, and the separation of the lamp and shelf from their backgrounds. The original balcony heights and mapped footprints are checked independently.
