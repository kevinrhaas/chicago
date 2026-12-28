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
cover a broader period than July 1. The two rideable hires have [fare notes](CHAIR-HIRE.md) that preserve the discrepancy. The three waiting chairs and eleven occupied chairs are separate from these hires. Their numbers are illustrative.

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
| [Joe Mangan and Bill Davis in a fair ricksha race, Historic Images, item 397575600504](https://www.ebay.com/itm/397575600504) | Two tall wire wheels, curved mudguards, a low footboard, two shafts and the crossbar at the runner's waist. The race vehicle provides a plausible profile. The [1933 passenger photograph](CHAIR-HIRE.md) supplies the raised hood. |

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

## Chairs in use (T-4597)

Until this round every chair stood parked at a station unless the visitor
hired one. The [Official Guide, p. 144](https://archive.org/details/officialguideboo00centu/page/n155/mode/1up)
offers wheel chairs and jinrikishas for hire, its [concession listings, p. 185](https://archive.org/details/officialguideboo00centu/page/n196/mode/1up)
name the Daggett Roller Chair Company for "roller chair and jinrikisha", and its
[printed p. 195](https://archive.org/details/officialguideboo00centu/page/n208/mode/1up)
says the chairs are "pushed by college boys who are also able to give
information about the exhibits". So on a July Saturday some are out.

Eleven chairs are on tour, one in each of eleven courts and walks: the North
Entrance plaza, the Avenue of Flags, the Hall of Science court, the General
Exhibits boulevard, the Electrical Group court, the Court of States, the
Agricultural Building approach, the Midway, the Midway show fronts, the
General Motors and Chrysler forecourts and the Travel and Transport grounds.
Each goes up and down one straight, 27 to 93 m long, at 1.08 m/s and turns in
a 1.5 m half circle at each end. A rider sits in it and a student walks behind
at the push bar. Both are figures of the shared people layer, the same ones a
hired chair uses. The generated crowd keeps 2.15 m off each straight, so
nobody stands in a chair's way. No straight was found on the model homes'
walks that is clear for 30 m, so no chair tours there.

The count, the straights, the pace and the riders are reconstructed
(L-1933-roller-chairs-in-use-4597). No source found says how many chairs were
out at once or where they went. The eleven chairs are one draw call (4,820
triangles each) and only those within 160 m of the visitor are drawn on Light
detail, 240 m on Balanced and 320 m on Full. `tools/fair_crowd_1933.mjs` lays
the straights and `tools/test_fair_strollers_1933.mjs` checks each one is on
paving every 0.25 m and clear of walls, kiosks and planting.
