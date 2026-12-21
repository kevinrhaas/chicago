# West of Jackson Park on July 1, 1893

The [street survey](NEIGHBORHOOD.md) provides the frame. Two groups can be placed outside the admission gates without assigning individual uses to the rest of Woodlawn’s representative frontages.

## The first University of Chicago buildings

From the north edge of 59th, about 60 m east of Ellis, follow the board walk north. The row on the left faces the open quadrangle. Four records cover one continuous 430-foot range.

[Rand McNally’s 1893 guide, p. 241](https://archive.org/details/randmcnallycosbi00lawr/page/241/mode/2up) bounds the campus by 57th, Lexington, the Midway and Ellis. The [University’s architectural history](https://architecture.uchicago.edu/locations/cobb_lecture_hall/) dates Cobb to 1892 and describes the plainer street side. The [1893 photograph from the Ferris Wheel, apf2-02562](https://photoarchive.lib.uchicago.edu/db.xqy?one=apf2-02562.xml), confirms the tall lecture hall, lower runs of gables and raised centre of the dormitories. The [other view, apf2-02561](https://photoarchive.lib.uchicago.edu/db.xqy?one=apf2-02561.xml), looks into the campus and shows trees beside walks and substantial open lawns. Neither exposure has a precise day.

Thomas Wakefield Goodspeed’s [1916 first-quarter-century history, pp. 223–224, and the plate facing p. 222](https://archive.org/details/historyofunivers00good/page/222/mode/2up) provides the following dimensions and sequence. The winter plate is particularly helpful for the large pointed opening between the paired pinnacles. Page 248 records young oaks and a few board walks in the opening year.

| North to south | Direct evidence | Reconstruction |
| --- | --- | --- |
| Cobb Lecture Hall | 160 × 80 ft, four storeys, south of 58th | The north end is 16 m south of the 58th centreline. Window grouping, heights and entrances are estimates. |
| Graduate Hall | Four storeys, 46 places | 67½ ft frontage |
| Middle Divinity Hall | Five storeys, 92 places | 135 ft frontage |
| South Divinity Hall | Four storeys, 46 places | 67½ ft frontage |

The dormitories total 270 feet. The model divides their frontage in proportion to capacity and uses an estimated depth of 60 feet. The setback, board walk and young oak sequence are approximate. The sources date the original buildings to 1892. They do not establish a full summer campus in 1893.

**Other campus sites.** [Goodspeed, pp. 227–230](https://archive.org/details/historyofunivers00good/page/228/mode/2up) identifies two further buildings present by July. The temporary library, gymnasium and press was completed in December 1892 in the northeast quadrangle. Its one-storey, flat-roofed brick envelope measured 100 × 250 ft with timber trusses above the roof. Snell Hall, on Ellis south of 57th, was occupied in April 1893. A period site plan is still needed to fix the footprints in that half of the campus. Kelly and Beecher were finished in summer and opened in October. Foster was finished in October. The Walker Museum dedication took place on October 2. These dates leave differing uncertainties about the construction visible on July 1. The scene leaves these sites open.

## Buffalo Bill’s Wild West

Approach from 62nd Street midway between the Illinois Central and Stony Island. The open end of the grandstand faces north. The arena can be entered on foot. The seating is a solid obstacle.

The [May 8 Tribune report](https://chicagology.com/columbiaexpo/fair025/) describes the previous afternoon’s performance in a wooden pavilion and a 63rd Street approach. The [promotional map reproduced with the report](https://chicagology.com/wp-content/themes/revolution-20/goldenage/1893wildwestshowmap.jpg) labels the camp and locates the horseshoe between 62nd and 63rd with the railroad to the west and the exposition to the east. The photograph of spectators’ seating at the same link shows timber posts and tiers under cover. It is an external attraction. A schedule in an advertisement cannot prove a particular performance on July 1.

The drawing is schematic. An arena 164 m across with two straight sides of 90 m, a semicircular end, 17 m of covered seats and two groups of canvas tents fits the dry street block. The precise depth, number of seats, roof, pennants, tent shapes and count are inferred. Each of the 50 grandstand bays and 24 tents has a collision polygon. They share a single pick record. The model makes no claims about exact camps, people or events. The drawing also advertises other blocks, which require independent verification.

## 59th Street hotels and utility lines

The [hotel findings](NEIGHBORHOOD.md#hotel-epworth-at-monroe-and-59th) stand. The [1893 official guide, p. 174](https://archive.org/details/officialguidetow00flin/page/174/mode/2up) calls the Manitoba Exhibit Hotel a four-storey frame building 90 × 240 ft near 59th on Stony Island. The exhibit entry on p. 165 places it south of the Midway. The [May 6 Tribune rate survey](https://chicagology.com/columbiaexpo/fair103/) supports a hotel near 59th but gives no door number. Do not use the northwest corner’s vacancy on the 1895 plan to settle that conflict. No second Manitoba structure is assumed.

The [56th Street view looking west, 1893](https://photoarchive.lib.uchicago.edu/db.xqy?one=apf2-03957.xml) shows slender poles with single or paired short crossarms, close to the street edge. The [57th Street crossing looking east, July 1892](https://photoarchive.lib.uchicago.edu/db.xqy?one=apf2-03961.xml) instead shows broad multi-tier crossarms on the right, shorter crossarms on the left and a raised crossing cabin with external stairs. These are separate corridors. The alignment at the tracks needs a post-construction check for July 1893 before extending a wire network or copying the earlier cabin into the scene.

## Verification

Run `node tools/test_fair_districts.mjs`. The west grounds assertions run in both detail tiers and cover dry placement, street clearances, the 430-foot range, the higher middle dormitory, pick ownership, height bounds and a clear route from the north into the show arena. The two groups are local to the 1893 street renderer. No other era, terrain field or compiled street row is changed.

### The riding show (T-4489)

The [Tribune account of May 7](https://chicagology.com/columbiaexpo/fair025/)
places the review first and describes a four-way race. The reconstruction
picks those two acts and closes with a salute. The riders are anonymous.
The eight faces come from the shared adult photograph collection. They
stand in for performers whose identities we have not assigned. We reuse
the 1904 working driver's clothes with coloured waistcoats and hats,
and the horses, gaits and fitted saddles used for the 1871 riding scenes.
These choices illustrate the action. We have no evidence for the cut
of the clothes or the pattern of the saddles in this particular race.

The performance loops during the two estimated show windows in
L-1893-wild-west-audience-4431. The account gives no July 1 running order.

In the 1893 scene, use `?anchor=wild_west_show` for the south rail at
2:30 pm. This visit borrows the afternoon hour without saving it as a
preference. At 8:30 pm the riders return for the evening show.
