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

Run `node tools/test_chrysler_views_1933.mjs` for Full and Light. The test checks the unchanged ground footprints, the four full-height walls with their bowed four-slot bays (see "The towers in four prints" below; before T-4594 it pinned four flat three-slot returns), 24 fins, raised lettering, paired doors and upper glazing. The photographs are linked for visual comparison. No image is embedded as a texture.

## Behind the glass (T-4446)

The round showroom's panes are clear glass, drawn as one transparent surface shared with General Motors, and the doors stay closed. Behind them a single lit room runs round the drum, 9 m deep from the glass, with a floor 0.3 m up and a ceiling at 7.0 m. Where the plan puts a pylon blade across it, the blade stands in the room. Each of the twelve bays between the doors shows one car on a low dais (every other bay on Light), moved along the bay where a blade crosses. The display bays under the viewing terrace are now 3.1 m deep, so a car can stand along each one; two bays in three hold one (one in three on Light). The two court windows open on rooms 2.5 m deep with one car along each. They are now in the 0 and 12 bays, because a pylon blade would run through the window room of the 8 bay. The cars are the fair's generic early-1930s sedan, and the depths, finishes and lamps are reconstructed (L-1933-motor-showrooms-4446). `node tools/test_chrysler_views_1933.mjs` checks the clear glass and lit room behind all sixteen bays, the count of cars behind the glass and in the terrace bays, and that no car stands in a pylon.

## The Elmhurst prints (T-4574)

Seven 1933 prints at the Elmhurst History Museum (`elmhurst_century_progress_prints_1933`) show the building closer than the views above. [The view along the pool from the north](https://hub.catalogit.app/elmhurst-history-museum/folder/entry/6f353790-a94c-11ec-b778-ad298ea8cc3e) and [the view across the test track](https://hub.catalogit.app/elmhurst-history-museum/folder/entry/6dffebe0-a94c-11ec-b778-ad298ea8cc3e) agree on these points.

- The walls are plain, smooth and white, with no base course and no joints that read at this distance. The paint is now a whiter tone (it was cream).
- The band at the head of the rotunda's lower glass is a gallery. People stand on it behind a thin two-rail guard. The model's band is now 0.95 m deep with that guard. Its true depth is not known.
- Beside each tall blade the wall with the dark slots is **curved**, and the terrace roof carries free-standing letters and three-tier disc lamps. Both are built now: see the next two sections.
- The six slots beside each name end in a row of small square openings at the top. Built since T-4603.


## The towers in four prints (T-4594)

Four of the Elmhurst prints show the towers from four sides: [M79.11.93 from the pool walk](https://hub.catalogit.app/elmhurst-history-museum/folder/entry/6f353790-a94c-11ec-b778-ad298ea8cc3e), [M79.11.66 from the north room's steps](https://hub.catalogit.app/elmhurst-history-museum/folder/entry/6dbb1ab0-a94c-11ec-b778-ad298ea8cc3e), [M79.11.71 across the test track](https://hub.catalogit.app/elmhurst-history-museum/folder/entry/6dffebe0-a94c-11ec-b778-ad298ea8cc3e) and [M79.11.65 from the south-east](https://hub.catalogit.app/elmhurst-history-museum/folder/entry/6db01e30-a94c-11ec-b778-ad298ea8cc3e). Read together they settle what the June stereo pair left open.

- **The wall beside each blade is as high as the blade.** In the test-track print its top line runs level into the blade's top and dips in a curve where the two meet. In the south-east print the same curve shows from the other side. The stereo study read this wall as a lower return standing at the blade's tip, about 2.45 m below it. That reading does not survive the perspective: the blade's side is traced 8.5 m long on the Sanborn sheet, and in the pool-walk print (camera about 85 m off) and the north-steps print (about 130 m off) the wall's top falls 7% and 6% below the blade's. A wall of the blade's own height standing 6 to 8 m behind the blade's tip gives exactly that. A lower wall at the tip does not fit both.
- **The slots belong to a separate, lower bay.** All four prints show four slots, not three, in a bay that stands in the corner between the wall and the blade. Its top is a distinct line about 2.5 m below the blade (the stereo study's intermediate step), and the wall rises behind it. In the two frontal prints the slots close up towards the outer end, as they would on a bay bowed away from the camera; fitted to the spacing, the bow has a radius of about 5 m.
- **The wall stands just proud of the name wall.** Its outer end shows a narrow return in the test-track print and a wider one, lit, in the pool-walk print. The six fins on the name wall run right up to it.

The model follows this reading. Beside each 116 ft blade a plain wall as high as the blade stands 1.8 m proud of the name wall and runs to the blade, turning into the blade's side on a 2.2 m concave radius. The bay bows on a 5.2 m radius from the blade's side, 2.0 m proud of the wall there and 0.3 m at its outer end, with four slots 0.41 m deep. Its top is 2.45 m below the blade and the slot heads 1.17 m below that, the heights the stereo study measured. The blades now stand about 6.7 m forward of the wall and read as fins from the gardens. Every depth and radius here is fitted by eye to the four prints; none comes from a drawing (L-1933-chrysler-towers-4594). The round form that shows through the gap in the test-track print, and the low blocks on the roof behind the walls in the south-east print, are not built.

## The terrace roofline (T-4594)

The pool-walk print and [M79.11.64](https://hub.catalogit.app/elmhurst-history-museum/folder/entry/6da521b0-a94c-11ec-b778-ad298ea8cc3e) show block letters standing on the east edge of the viewing terrace's roof, in front of its rail: FARGO at the north end, with more names beyond. The north-steps print reads DESOTO and CHRYSLER along the same edge, and two shorter names nearer the rotunda that do not resolve. The catalogue's notes on the two night prints list PLYMOUTH, DODGE and DESOTO in lights. The model sets five names along the edge, from the rotunda northwards PLYMOUTH, DODGE, DESOTO, CHRYSLER, FARGO, in letters 1.15 m high. The order of the first two is a guess.

The same prints show white standards along the terrace, tall and short by turns on the pool side, each carrying a conical cap over two discs. The model stands thirteen on the east side (6.1 m and 3.5 m by turns) and eight on the west (3.5 m). Their undersides light at night. Counts, spacing and heights are by eye (L-1933-chrysler-roofline-4594).

The long pool on the axis north of the rotunda is built since T-4634 (next section). The row of small square openings at the head of the six slots beside each name is built since T-4603, 0.34 m square by eye.

## The fountain pool (T-4634)

Three Elmhurst prints (M79.11.66 from the north room's steps, M79.11.93 and M79.11.64 from beside the water) and the [June 20, 1933 stereograph](https://calisphere.org/item/ark:/13030/kt2k401308/) show a long basin on the building's axis. Its low pale coping steps out four times, a jet rises in the middle of each wide place, and low slab benches stand in threes along the narrow ones. Paving runs from the viewing terrace to a row of flat disc parasols on the east side. The model had the main walk and a lawn there.

M79.11.66 fixes the plan. With the pylons' traced positions and heights as control, the 2,400-pixel scan fits a focal length near 2,740 pixels and a camera about 6.4 m up. On that fit the basin runs from about 42 to 124 m north of the showroom's middle. It is about 7.2 m across at its narrow places and 10 m at its wide ones, with a jet every 23.6 m. These figures are good to a metre or so along the axis and less at the near end.

Not settled, and how the model treats it:

- **The castings at the jets.** The prints show something dark and engine-like on each jet's base. What it was is not established, so only the round base and its pipe are built.
- **The slim evergreens.** Two undated prints (M79.11.93, M79.11.64) show clipped evergreens beside the water. The dated June 20 view and M79.11.66 show none, so none stand on July 1.
- **The jets' height, the water's depth and the basin's colour** are estimates.

The water is one transparent mesh. Its reflection of the round showroom, the towers and the sky is worked out from the eye line in the shader, with no second render of the scene. Run `node tools/test_chrysler_pool_1933.mjs`. The liberty is L-1933-chrysler-pool-4634.
