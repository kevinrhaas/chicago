# Roller chairs and rickshaws, July 1933

[Passenger views and reconstruction notes](RIDING-VIEWS.md)

The two Daggett hires give a seated view of the fair at walking speed. In the
Stops list choose **Roller chair · Avenue of Flags** or **Rickshaw · Court of
States**. Board at either end. A hire waits until someone takes it. Request
the next stop to alight, or stay seated to return. The two outings follow
open parts of the traced promenades. Their endpoints, speed, turnarounds and
pauses are reconstruction choices. No evidence of a fixed timetable or an
assigned line was found. Each hire has its man (T-4430): a college student at
the chair's handle and a runner in the rickshaw's shafts, on the people rigs, who
walks beside it while the visitor pushes or pulls. Their white duck jacket and
cap are reconstructed (L-1933-roller-crew-4430).

## Evidence for service

The [1933 Official Guide](https://archive.org/details/officialguideboo00centu)
lists both types under “Conveniences Within the Grounds” on printed p. 144.
College students could explain exhibits as they pushed visitors around the
grounds. The guide names the Daggett Roller Chair Company on p. 185. Its tour
on p. 195 distinguishes four-wheel roller chairs and rickshaws. That page
also mentions kiddy cabs at 75 cents a day. Their body type and operation
still need checking.

Page 144 gives 900 chairs and a rate of $1.40 per hour, while p. 195 gives
$1 per hour for roller chairs and $1.40 for rickshaws. Lenox R. Lohr's
[Fair Management, p. 183](https://archive.org/details/fairmanagement00lohrrich/page/182/mode/2up)
recalls 950 chairs and 39 rickshaws in use during the fair. Those totals
cover a broader period than July 1. The reconstruction offers one of each
without assigning a price or a daily fleet count.

## Photographs and interpretation

The following references are scans of prints offered for sale. Listing dates
and captions have limited authority. No image is redistributed. The views
inform the vehicles' appearance without fixing the date or position of a
particular hire.

| Photograph | Visible detail used |
| --- | --- |
| [Roller Chair Depot Rental Area, item 306492781143](https://www.ebay.com/itm/306492781143) | Tall horizontally padded backs, open rail sides, broad footboards, small paired front wheels and flat shades on narrow struts. |
| [Roller Chair Corral, item 306494204191](https://www.ebay.com/itm/306494204191) | In profile the rear discs are about twice the front wheel diameter. Light and dark discs appear together. |
| [Firestone Singing Fountain, item 147726705295](https://www.ebay.com/itm/147726705295) | A partial rear view at the right edge shows a scalloped valance, rear handle and the dark numerals 607 on a light plate. |
| [Joe Mangan and Bill Davis in a fair ricksha race, Historic Images, item 397575600504](https://www.ebay.com/itm/397575600504) | Two tall wire wheels, curved mudguards, a low footboard, two shafts and the crossbar at the runner's waist. The race vehicle provides a plausible profile. Routine passenger equipment may have differed. |

The guide uses “pushed” in the p. 195 passage about college attendants.
The race photograph places the runner ahead of the rickshaw. Dimensions,
upholstery, hardware and paint remain estimates. Chair 607 supplies the
plate reference. Its presence on the Avenue of Flags is conjectural.

## Placement and verification

The Avenue route follows the 12 m central strip of Leif Eriksen Drive
between the two rows of standards. The island outing follows the “Federal
dome axis across Court of States” walk. Both swing back on the same paving
with a 1.75 m turn radius. The app uses two passenger stops per outing.

Run `node tools/test_roller_chairs_1933.mjs` from `chicago/4d`. This checks
the generated road or paving beneath the carriage and wheels, dry access
points, forward visibility, boarding holds, motion and return in both detail
settings. `node tools/test_fair_transit_1933.mjs` exercises passenger
controls in the assembled fair.
