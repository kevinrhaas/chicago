# The Glass Block Building from the model home walk

Stand at east 2324 m, north −4776 m, facing 109° with a 12° upward tilt.
Look for the dark fin over the entrance, the gold panel on the left return
and the blue-green walls behind it. The flowers inside the doorway belong
to the landscape pavilion of the James W. Owen Nurseries. Owens-Illinois
supplied the glass.

## July 1, 1933

The [Official Guide, printed page 70](https://archive.org/details/officialguideboo00centu/page/n79/mode/1up)
gives a 50-foot central shaft. It describes painted colourless glass blocks
about the size of paving bricks. The 15.24 m height applies to the tip of
the dark fin. The [April plan](https://www.loc.gov/resource/g4104cm.g017901933/?sp=4)
shows a taller 60-foot tower. The [plan comparison](MODEL-HOMES.md#owens-illinois-glass-block-building)
explains the existing footprint and the 10- and 16-foot wing roofs.

Allen D. Albert’s [1933 Official View Book, PDF leaf 47, upper left](https://archive.org/details/officialviewbook00cent/page/n46/mode/1up),
from the University of Connecticut Libraries copy, shows a dark central
stripe rising above red and orange shoulders. The former model ended all
three at one height and carried the yellow side panel almost to the roof.
At a page width of 1,900 pixels the dark tip is near y = 49, the threshold
near y = 491 and the top of the yellow panel near y = 155 on the right.
The model places the head of that field at three quarters of the height.
A raised red border returns across the top. Pale vertical strips break up
the cool wings. The narrow entrance canopy casts a shadow over three
horizontal lines above the doors.

The illustration gives relative proportions. The 45 cm and 97 cm drops,
projection depths, reversal of the side pattern on the far wall, paint
shades and door trim are estimates. The plate and text do not establish
which lights were on that evening. The opaque glass material approximates
diffuse reflection. The [nursery display](HOME-PLANNING-DETAIL.md#glass-block-building-and-johns-manville)
and the visitor’s path remain unchanged.

T-4624. On a phone each wing read as one tinted sheet, because Light grouped the blocks nine to a
pane. Light now groups four, and about a third of the blocks in both modes take a paint a tone lighter
or deeper than their neighbors. The guide says the blocks were painted; how evenly is an estimate.

## Repeat the comparison

Run `node tools/test_glass_views_1933.mjs` from `chicago/4d`. The test
casts rays through the Full and Light meshes, including the open sky over
each shoulder. It also checks the mapped footprint, painted glass, canopy,
transom and sightline to the nursery exhibit. The existing
`owens_illinois_glass` visitor view in `tools/test_fair_entrance_views.cjs`
uses the position above.
