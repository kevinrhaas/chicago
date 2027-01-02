# Lowney’s chocolate pavilion by the Peristyle

At E 5202, N −11765.24, face east and look up 12°. The letters follow
the curve of the building. Stand between two columns to see the lower
shop windows behind them. From there it is possible to walk around the
whole shop under the cornice.

## What the photograph establishes

The [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg)
(`union_news_jackson_park_1893`, L-22, key kk) places Lowney’s round
concession on the Music Hall side of the Water Gate. The center of the
traced twelve points is approximately E 5218.00, N −11765.24.
[Arnold and Higinbotham, Official Views, plate 14](https://www.gutenberg.org/files/22847/22847-h/images/014.jpg)
(`official_views_columbian_1893`, *A Chocolate Pavilion*) identifies
the shop by name. The state names in the background belong to the
Peristyle. The photograph establishes the appearance during the 1893
season. The exact day and the presence of each movable object on July 1
or July 8 are unknown.

Nine shafts can be followed across the foreground. They are fluted, with
molded bases, leaf capitals and corner scrolls. The shop has a second row
of windows above the main display glass. The projecting band outside
the colonnade reads **CHOCOLATE BON BONS.** and **LOWNEY**. Above it,
small scallops stand in front of the drum. Arched lights alternate with
relief panels. The crown has overlapping scales and a small finial,
partly cut off in the photograph.

## Fitting the circle

The following approximate readings use the full plate reduced to 1350 ×
1081 pixels, with the origin at top left. Each column of the table gives
one shaft measured against its base and the underside of the cornice.

| Reading | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Axis x | 267 | 306 | 385 | 495 | 634 | 775 | 900 | 986 | 1034 |
| Cornice y | 460 | 448 | 436 | 422 | 416 | 419 | 428 | 440 | 456 |
| Base y | 889 | 894 | 900 | 904 | 906 | 907 | 905 | 903 | 894 |

The fit assumes a level camera looking east, its eye 1.65 m above
the plaza. Hold the registered 10 m height and use the top crop near
row 77 as a weak control on the finial, with half weight on the residual.
The assumed apron height is 0.074 m. Fit the three readings per shaft
by least squares with equal spacing around a circle. Vary the ring
radius, phase, cornice height, distance, focal length and principal point.
For shaft index `i` from −4 through 4, angle `a = 2π(i − phase)/count`
and scale `s = focal / (distance − radius × cos(a))`, the projection is
`x = cx + s × radius × sin(a)` and `y = cy + s × (1.65 − height)`.

The lowest residual for 18 through 26 shafts came at 20 shafts, about
2.0 px RMS. At 19 and 21 the errors were 2.6 and 2.2 px respectively.
The chosen radius is 4.709 m, phase 0.145 bays and cornice underside
5.136 m. The camera is 29.384 m west of center, principal point
(654.975, 755.732), focal length 2386.804 px. This is a working
perspective for comparing the pavilion in isolation. One view cannot
determine its absolute height, the exact camera bearing or the count
on the hidden side. The scale depends on the assumed height and eye.

## The height, corrected

The 10 m above was an assumption, and the fit only holds as a ratio to it. Two other measures agree on a building half as large again. The man at the counter in plate 14 is 1.7 m tall at about 1.45 times the assumed scale, and in plate 115 the pavilion reaches about 15 m against the Peristyle behind it. At that size the building also fills the circle on the plan, which the 10 m version left half empty. The model now multiplies everything in this section by the plan radius over 5.32, which makes it **14.55 m** high. Menier's pavilion, seen only from afar in plates 12 and 115 as its match, uses the same drawing at its own plan radius (13.43 m), without lettering.

The photographed right edge of the apron near x 1093 gives a radius
of about 5.3 m with that camera. The map symbol extends to about 7.7 m, which the enlarged building now fills. The walker
meets the shop, columns, pots and placards individually. The surrounding
plaza remains open.

## Liberties and checks

The plaster, metal, glass and roof colors, the use of ten drum lights,
the rear repetition, shop doors, depth of the reveals, individual
carvings, pot locations and plant species are estimates. The shapes
of the roofing scales and capital leaves are simplified. The small
shop band shows CHOCO…ECTIONS. The Full detail reading
**CHOCOLATE CONFECTIONS.** fits the visible ends and space hidden by
the column. The placards are blank because their writing is unclear.
Other partly hidden lettering, the display contents and small shade on
the right are unresolved. Light retains the silhouette, the two large
signs, the windows and the same walking clearances.

Run `node tools/test_lowney_1893.mjs` from the 4D directory. It tests
all twenty shafts and the gaps between them at eye level, picks the
pavilion, and walks two circuits on the Jackson Park heightfield in
both detail settings.

For the plate comparison the Full district tile containing just Lowney
was temporarily exported with its center at the origin and grade at zero.
The vertex colors were retained without the shared opening atlas.
`node tools/photo_match.mjs camera.json --glb model.glb --out review`
produced the comparison at the camera above. This checks the elevation
in isolation. The app continues to draw the pavilion in its district
tile without a separate model download.
