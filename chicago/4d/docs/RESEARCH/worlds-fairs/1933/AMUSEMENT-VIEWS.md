# Looking across the 1933 Midway

From the entrance of Flying Turns, turn west toward the two circular rides and the high fan of the Duke Mills show. [The plan and guide entries](RIDES.md) establish the setting. The 1933 season photographs do not establish exactly which equipment or signs were in place on July 1. The cars remain stationary.

## What the photographs show

- **Flying Turns.** In the [Library of Congress street view, LC-USZ62-30120](https://www.loc.gov/pictures/item/2017658565/), inspect the left edge of the 1536 × 1079 original. Two little hoods stand against the dark end fascia near (26, 444) and (83, 444). A longer row turns along the street edge near x 245–285. The name sits above a narrow gap, with pale framing behind it. The reconstructed hoods tilt back toward the sign. Their spacing, angle, lens shape and number along the street are estimates. They do not cast individual beams.
- **Lindy Loop.** At x 1150–1528 and y 440–646 in the same view, the rows of lights follow the upper curves. Pale metal frames return toward the floor of the cars. On [postcard 18](https://www.loc.gov/pictures/item/2025665694/), the 3387 × 2201 front scan shows a pale circular cap and narrow dark band behind the cars near (1680, 1320). The model interprets this as a housing over the hub. Its diameter and height, the bend of the supports, and the bulb count are estimates.
- **Bozo.** The street view at x 700–950 and y 365–435 shows the repeated low scallops and bright drops below. The model uses one pendant under the middle of each curved edge. The depth of the curve and the length of each fitting are estimates. The lamps on both rides use the existing evening light setting.
- **Duke Mills.** On postcard 18, the rear of the fan near (1770, 1460) has a dark rim and radiating strips above the roof. The relief on the street side, the number of ribs and their colors are estimates. [The guide advertisement on page 166](https://archive.org/details/officialguideboo00centu/page/n177/mode/1up) supplies the lettering on the two posters. The postcard does not show that face of the building.

Neither image resolves an admission window in enough detail to reconstruct the joinery. For both booths the model estimates two openings in a glazed screen, a narrow tray and metal frames. The Duke Mills doorway extends 1.16 m into the building, with the walking boundary at its entrance and around the booth. At Flying Turns both [lanes beside the counter](FLYING-TURNS.md) remain open to the rear rail.

## Comparing the elevated view

Use the 902 × 596 [southward photograph](https://chicagology.com/centuryprogress/1933fair13/) and the [elevated camera](RIDES.md#lindy-loop-and-bozo). Pixel coordinates start at the upper left. The model uses a common level ground plane for this projection.

| Sign center | Approximate print position | Model position |
| --- | --- | --- |
| Flying Turns, short end | (390, 230) | (384, 217) |
| Lindy Loop | (623, 342) | (623, 342) |
| Bozo | (747, 248) | (747, 248) |

The two ride signs informed the original camera fit. They help detect later changes. The Flying Turns name appears against the fascia in this elevated view. The street photograph shows the board above the fascia. Keeping the raised version leaves it about 13 pixels high in the elevated view. The timing of any change to the sign is unresolved.

## Visitor positions

Use the walker's usual eye height. East and north are metres. Yaw is clockwise from north and pitch is positive upward.

| Site | East | North | Yaw | Pitch |
| --- | ---: | ---: | ---: | ---: |
| Flying Turns | 2213.67 | −4381.68 | 69.8° | 6° |
| Duke Mills | 2154.50 | −4350.97 | 257.8° | 9° |
| Lindy Loop | 2169.20 | −4341.10 | 144.4° | 7.8° |
| Bozo | 2185.45 | −4366.80 | 177° | 17° |

Run `node tools/test_amusement_views_1933.mjs` to check the four visitor views, approach clearances, ticket slots, fan, lamp placements, curved supports and elevated sign controls in both detail settings.
