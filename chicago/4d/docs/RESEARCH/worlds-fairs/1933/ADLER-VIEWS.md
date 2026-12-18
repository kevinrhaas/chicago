# Adler’s west elevation on July 1, 1933

Walk east along either side of the reflecting pools. Look for the narrow copper folds at the base of the dome. At the steps, a small framed case stands against the granite pier between the two banks of blue glass doors. See [Adler’s building and esplanade study](ADLER.md) for the mapped footprint, roof profile and zodiac panels.

## What the photographs show

- The [1933 Official Guide, printed page 43](https://archive.org/details/officialguideboo00centu/page/n50/mode/1up) shows two dark rectangular openings in the drum from the southwest. Several tightly spaced bands sit below the wider courses of copper. The [January 1930 construction photograph](https://commons.wikimedia.org/wiki/File:Adler_Planetarium_-_January_1930.jpg) shows the folds and the permanent inscription THE ADLER PLANETARIUM.
- The [day](https://chicagology.com/wp-content/themes/revolution-20/century/planetariumday.jpg) and [night](https://chicagology.com/wp-content/themes/revolution-20/century/planetariumnight.jpg) photographs by Kaufmann & Fabry show the upright case on the center pier. [Chicagology](https://chicagology.com/centuryprogress/1933fair60/) credits both images to *The Official Pictures of Century of Progress Exposition Chicago 1933*. The case was missing in the earlier reconstruction.
- An [undated close view of the entrance](https://chicagology.com/wp-content/themes/revolution-20/century/adlerplanetariunmentrance.jpg) on the same page shows narrow vertical folds along the sides of the recesses, paired panes, four lights over each leaf and a dark title above the doors. The case spans about two thirds of the pier and one third of the clear opening height. The model estimates a width of 0.80 m and a height of 1.06 m. The insert is blank because its contents are illegible.

The upper PLANETARIUM lettering appears in the night photograph and close view. Neither the guide nor the daytime esplanade photograph clearly shows that second sign. Its installation date remains unknown, so the July 1 model omits it. The [floor plan reproduced with Philip Fox’s account](https://chicagology.com/wp-content/themes/revolution-20/century/adlerplanetariumfloorplan1933.jpg) also suggests a second, lower flight across the apron. Its relation to the fair’s finished grade remains unresolved. The existing stair and visitor landings keep their elevations.

## Reconstruction and checks

Three folds in the bottom copper course follow the tight spacing visible in the guide. The sheet edges share the same rings. The small openings now recess 0.22 m into the drum. Their depth, the three sloping blades in Full mode and the continuation of the alternating pattern on the far side are estimates. The bronze finish, fluting depth and transom color are interpretations. The doorways retain their 0.92 m recess.

For the entrance, use E 2532, N −2278.9, bearing 89°, pitch 11°, eye height 1.65 m and vertical field of view 33°. Step north to E 2540, N −2272.2, bearing 122° and pitch 10° to inspect the folded jambs. The [museum study](MUSEUM-CAMPUS.md) gives the longer guide camera. The guide’s silhouette appears taller relative to its width. The model retains the roof radius from the landmark survey and the existing stepped heights.

Run `node tools/test_adler_views_1933.mjs` to check the case, door rails, transoms, six drum recesses and lower folds in Full and Light. The adjacent `test_museum_campus_1933.mjs` checks passage up to both doorways and back. The `test_adler_esplanade_1933.mjs` walk checks both poolside paths.
