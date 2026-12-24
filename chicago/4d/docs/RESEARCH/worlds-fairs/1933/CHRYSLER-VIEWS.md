# Chrysler Motors from the gardens and the Maya Temple

Follow the [south walk](SOUTH.md#chrysler-motors-building-exterior) to the circular showroom. The earlier reconstruction put a doorway and canopy on each side of the path. The [1933 Official Guide, printed page 52](https://archive.org/details/officialguideboo00centu/page/n59/mode/1up) shows a narrow bright pair directly under the opening between the highest pylons. The showroom now has a central pair beneath a continuous projecting band. The intermediate step in each tower is easiest to see from the other end of the garden.

## The June skyline

[Chrysler Motors Building, south along the fountains, June 20, 1933](https://calisphere.org/item/ark:/13030/kt2k401308/) gives a view eleven days before the scene date. In the right half of the Keystone-Mast stereo pair, read the silhouette from the open center outwards. A narrow blade steps down to a broad shoulder with three deep vertical shadows. A second drop leads to the long wall with six narrow fins alongside the lettering. In the earlier reconstruction the wall ended short of the blade, leaving a strip of sky where the shoulder should be. The raised names also sat well down the wall. Both names now begin close to the outer edges and finish just below the coping.

[The view from the opposite approach](https://calisphere.org/item/ark:/13030/kt9m3nc3xq/) shows the same three heights. The [April Sanborn sheet](https://www.loc.gov/resource/g4104cm.g017901933/?sp=4) supplies the original 100 and 116 ft tiers. On the stereo view the intermediate step lies roughly halfway between them in projection. The model takes 2.45 m off the taller blade for this step. A 7.16 m return fits beside it without obscuring the outer fins in the two frontal views. The three slots in each return are 0.72 m wide and 0.41 m deep. The photograph shows the dark lines, leaving their exact section and dimensions uncertain. The sides meet the traced pylons over the showroom roof.

## The showroom and the northern display room

The guide shows a low horizontal bar across the upper windows and much wider panes either side of the narrow entrance. The new glazing sits 0.22 m behind the outer face. Each door is about 1.06 m wide. The walk axis falls a little over two metres from a joint in the traced ring. The paired doors occupy that position. The other three approaches repeat the arrangement by inference. The remaining pane divisions, transom height, handle shape, aluminum trim and blue-gray glass are estimates. The exact appearance behind the glass remains unresolved. The [viewing gallery and inner court](TRANSPORT.md) retain their earlier displays.

At the other end of the long gallery, [Chrysler Exhibit from Maya Temple](https://calisphere.org/item/ark:/13030/kt1199p554/) shows a curved wall carrying three names above the low roof. DODGE is legible. The more oblique lettering appears to read PLYMOUTH and DE SOTO. The [inner court view](https://calisphere.org/item/ark:/13030/kt0x0nb94f/) also shows the DE SOTO spelling. The flanking names, spacing, angular position and 0.95 m letter height are reconstructed. The nearby projecting pier and exact entrance recesses in the Maya Temple view need further study. The photographs other than the June 20 view are dated to 1933 without a day. These comparisons do not establish the colors or any particular demonstration on July 1.

## Visitor views

The first two poses are ground-level comparisons. They face a few degrees off axis so the center of a narrow phone view falls on the pylon beside the open gap. The third is closer to the north room than the elevated historical camera. All three target `chrysler_motors`.

| Approach | East (m) | North (m) | Heading | Pitch | Vertical field |
| --- | ---: | ---: | ---: | ---: | ---: |
| South walk | 2461.35 | −5568.28 | 340.79° | 16° | 51° |
| North, facing the showroom | 2422.90 | −5430.25 | 168.40° | 13.8° | 40° |
| North display room | 2363 | −5312 | 159° | 6° | 39° |

Run `node tools/test_chrysler_views_1933.mjs` for Full and Light. The test checks the unchanged ground footprints, four stepped returns and twelve recesses, 24 fins, raised lettering, paired doors and upper glazing. The photographs are linked for visual comparison. No image is embedded as a texture.

## Behind the glass (T-4446)

The round showroom's panes are clear glass, drawn as one transparent surface shared with General Motors, and the doors stay closed. Behind them a single lit room runs round the drum, 9 m deep from the glass, with a floor 0.3 m up and a ceiling at 7.0 m. Where the plan puts a pylon blade across it, the blade stands in the room. Each of the twelve bays between the doors shows one car on a low dais (every other bay on Light), moved along the bay where a blade crosses. The display bays under the viewing terrace are now 3.1 m deep, so a car can stand along each one; two bays in three hold one (one in three on Light). The two court windows open on rooms 2.5 m deep with one car along each. They are now in the 0 and 12 bays, because a pylon blade would run through the window room of the 8 bay. The cars are the fair's generic early-1930s sedan, and the depths, finishes and lamps are reconstructed (L-1933-motor-showrooms-4446). `node tools/test_chrysler_views_1933.mjs` checks the clear glass and lit room behind all sixteen bays, the count of cars behind the glass and in the terrace bays, and that no car stands in a pylon.

## The Elmhurst prints (T-4574)

Seven 1933 prints at the Elmhurst History Museum (`elmhurst_century_progress_prints_1933`) show the building closer than the views above. [The view along the pool from the north](https://hub.catalogit.app/elmhurst-history-museum/folder/entry/6f353790-a94c-11ec-b778-ad298ea8cc3e) and [the view across the test track](https://hub.catalogit.app/elmhurst-history-museum/folder/entry/6dffebe0-a94c-11ec-b778-ad298ea8cc3e) agree on these points.

- The walls are plain, smooth and white, with no base course and no joints that read at this distance. The paint is now a whiter tone (it was cream).
- The band at the head of the rotunda's lower glass is a gallery. People stand on it behind a thin two-rail guard. The model's band is now 0.95 m deep with that guard. Its true depth is not known.
- Beside each tall blade the wall with the dark slots is **curved**: a concave quarter-round sweeping from the blade back to the flat shoulder, with three or four slots. The model keeps the flat stepped return of the stereo study. Rebuilding it as a curve needs a camera solve on one of these prints, because the two prints disagree by eye on its height against the shoulder.
- Free-standing letters stand along the terrace roof above the long wing (FARGO is legible at the north end; a night print lists PLYMOUTH, DODGE, DESOTO and CHRYSLER on the roofline), with three-tier disc lamps on tall standards. Neither is built.
- The six slots beside each name end in a row of small square openings at the top. Not built.
