# Two clipped borders at the 1933 fair

## The twelve pools at Adler

Stand west of the first pool at E 2326 m, N −2281.93 m. Look east at 89.22°, with the eye 1.65 m above the promenade and the camera tipped down 3°.

In [Kaufmann & Fabry’s daylight photograph](https://chicagology.com/wp-content/themes/revolution-20/century/planetariumday.jpg), the pale crossbars divide the pools. The two dark planted borders continue beneath the lamps. Individual tips rise above the sheared line, clearest below the first light on the left. The outer hedges sit behind benches and have longer stretches hidden by trees. [Chicagology](https://chicagology.com/centuryprogress/1933fair60/) credits this picture to *The Official Pictures of Century of Progress Exposition Chicago 1933*.

The previous hedge model shortened each section, leaving a slit under the foliage at every joint. The straight sections now extend to the ends of their assigned beds. Their shoulders share a crest and some shoots previously buried between neighboring sections now break the upper outline. The four continuous runs, 13.75 m section lengths and exact clipping heights are reconstructions. The same straight clipping profile serves the shorter fair borders. They keep their own spacing and openings.

## The Electrical Court

Stand inside the northeast sweep at E 2369 m, N −3171 m. Face 112° and tip down 8° to sight along the curve toward the eastern opening.

The lower right of [Newberry 417261, *Circular Court of the Electrical Building*](https://collections.carli.illinois.edu/digital/collection/nby_teich/id/417261) shows a low, dark hedge curving around the fountain walk. That colored postcard gives the shape. [Newberry 417409](https://collections.carli.illinois.edu/digital/collection/nby_teich/id/417409) shows the planted setting and tiers in a photograph. The seating in [Newberry 416764](https://collections.carli.illinois.edu/digital/collection/nby_teich/id/416764) partly hides the border from another direction.

The twelve hedge centers in the [planting register](../../../../data/traces/fairgrounds/1933/lagoon-details.json) lie within a centimeter of a 14 m radius around the modeled fountain. Adjacent centers in each run are 18° apart. The soil, foliage and clipped shoulders now follow that arc. The four approaches stay open. As in the [garden study](GARDENS.md), the positions of the openings, radius, species, leaf colors and state of growth on July 1 are estimates.

## Checks from the walk

Run `node tools/test_adler_esplanade_1933.mjs` for Light and Full. Downward rays test the permanent foliage without the close leaf sprays. Before this change, none of 44 joins at Adler and none of eight at the Electrical Court reached the test height. All 52 now do. The test samples the openings on both sides of their centerlines and checks the outer edge of the curve. It also walks the two lanes beside Adler’s pools.

The twelve curved sections use a separate instanced mesh with the same leaf material. Each retains 288 triangles. The close shoots use the existing batch and follow the tangents to the curve. No photographs are embedded in the renderer.
