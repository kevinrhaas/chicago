# Walking the fair approaches

All eight reports reproduced in the July 1893 model. Many of the map lines ended at a wall. Paving is clipped around building footprints at compile time, so the display could look clear while following the original line still led into a wall. The [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) guides the building positions. The bends, widths and clearances here are walking estimates.

| Approach | Before | Where to walk |
| --- | --- | --- |
| Transportation Annex Elevated | From the west, the trackside route hit the rear concourse rail at 4356.87, −11920.63. From the square it crossed a ticket booth and a stair rail. | From the Service Track entrance take the west walk south around the Annex. Pass the track displays and turn between the booths at 4394.29, −11967.92. Climb the center stair. The old path between the Annex buildings ends before the deck. |
| Gallery garden terrace | Each end extended about 60 cm inside the Fine Arts wings. | Follow the garden bends between the wings. Both ends now stop about 1.4 m from their walls. |
| Colorado and Michigan | The western end ran 59 cm inside Colorado and the eastern end met the Michigan wall. | Follow the 50 m link across the open court, stopping short of each façade. |
| New South Wales | The line entered the west wall by 1.24 m. | From Haiti turn around the southwest corner and join the avenue facing the south steps. |
| Illinois east walk | The line started inside Illinois and ended on a bank only 1.62 m from water. | Follow the level curve from the east wall to the crescent and bridge landing at 4470, −10946.70. |
| Horticulture north court | Both ends met walls. | Walk the 80 m path inside the north garden. The walls enclose the garden. |
| Horticulture south court | Both ends met walls. | Walk the 82 m path inside the south garden. No through passage into the glasshouse is inferred. |
| Polish Café | The approach ran 80 cm into the café. | Cross the parade and stop 1.4 m short of the oblique frontage. |

The [station study](NEIGHBORHOOD.md#walking-the-steps) explains the 81 treads and raised deck. The model supports one walking level at this location. The trackside spur and the public stair approach remain separate. The visitor can use the historic exit stair in both directions.

## Midway and island paths

Four booths obstructed the west subway approach from 60th Street. The walk now passes the fronts of the booths. Both of the modeled Java Village openings were already usable. The earlier line ran straight through the ticket box and the north compound line clipped a gatepost. The revised lines split left and right, then meet in the inner court. The route inside the court passed unchanged.

At the island fork, turn inland clear of the Fisheries rail before taking the east path. The paving follows the bank around to the east stair of the Ho-o-den. At Hunters’ Camp, a short path joins the two bridges. A spur leads to the cabin.

## Photograph positions

The outdoor exhibits promenade to Anthropology and the Windmills and French Colonies walk already passed in both directions. The [Anthropology camera](EXHIBIT-PHOTOS.md#the-twenty-three-original-views) was a separate problem. Its fitted eye at 5403.65, −12392.21 lies inside French Colonies. The walking view moves 6 m along the center sightline. It reaches the building from the public approach without moving the survey camera or changing the scan.

Agriculture stays in Inspect because Manufactures blocks the fit. [Compare views](../PHOTO-CHECKS.md) labels the closer positions for Cairo, the Cairo minaret and the Field Museum Libbey view. The shifts of 22, 10 and 29 m respectively clear the Ferris Wheel, the Persian concession and Venice and Murano Glass. The other Libbey photograph retains its walking position.

## Repeat the checks

After building the 1893 context and pictures, run `node tools/test_fair_approaches_1893.mjs` from `chicago/4d`. The test follows the named traces out and back in Full and Light, climbs the central stair and verifies the return to grade. It checks each offered photo position after an idle frame, when the walker first resolves collisions. At Anthropology it also checks which building is under the center of the camera. The test uses the terrain, decks and static obstacles without a moving crowd.
