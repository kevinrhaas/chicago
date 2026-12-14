# The three museums at the 1933 North Entrance

A visitor arriving from the city could see the Field Museum and Shedd Aquarium before crossing to Adler Planetarium on Northerly Island. These buildings predate the fair. The exterior study uses the July 1933 scene, without later additions. It covers the three records below and the stairs at their public entrances.

## Plan and views

The ground outlines and their orientation come from [Sanborn, April 1933, image 1](https://www.loc.gov/resource/g4104cm.g017901933/?sp=1) (`sanborn_1933_century_progress`, Library of Congress, Geography and Map Division). The full-resolution scan matches the digest in `sanborn_inputs.json`. The Field Museum corners and the center of the Adler shell are controls in the existing registration. Their fit cannot establish independent positional accuracy. Dimensions below refer to the heights or plan readings carried in the [north district](BURNHAM.md).

The [Official Guide](https://archive.org/details/officialguideboo00centu/page/n50/mode/1up) (`century_of_progress_1933_official_guide`) supplies the exterior photographs. The [Official View Book](https://archive.org/details/officialviewbook00cent) (`century_of_progress_1933_official_view_book`) supplies a separate period comparison and descriptions. Its editors discuss artists' drawings and colored photographs on PDF page 11. The colored views can suggest a hue but cannot establish a paint or metal specification. All palette choices and the fine detail of the architectural orders are conjectural.

### Adler Planetarium · `adler_planetarium`

The [guide, pp. 42–44](https://archive.org/details/officialguideboo00centu/page/n50/mode/1up) describes rainbow granite and a western stair overlooking twelve pools on the Terrazzo Esplanade. The photograph at the top of p. 43 shows the setbacks, block joints, stepped cheeks beside the stair, small openings in the drum and strong horizontal bands on the dome. The View Book text on PDF page 41 describes blue and gold glass doors. The model keeps the twelve-sided outline, the 26-foot upper setback and 60-foot dome height. The 19-foot lower setback, the two door groups, the drum height, the fourteen bands, the granite joints and the bronze tone are estimates. Carved reliefs and inscriptions await closer views.

### Field Museum of Natural History · `field_museum_natural_history`

The [lower photograph on p. 43](https://archive.org/details/officialguideboo00centu/page/n50/mode/1up) shows the central six-column portico, deep openings, a low pediment, two tiers of windows between tall supports and a pediment over an end pavilion. The [View Book, PDF page 63](https://archive.org/details/officialviewbook00cent/page/n62/mode/1up) offers a second oblique view. The model carries the long wings to the 57-foot reading. The 74-foot ridge is the earlier district estimate. Its roof spans the two end porticoes. The model repeats the photographed order on both principal elevations and continues the window rhythm around the ends. The return bays, clerestory openings, tread count, pilaster depths and shallow corner roofs remain conjectural. Carved ornament and roof sculpture remain unresolved.

### John G. Shedd Aquarium · `john_g_shedd_aquarium`

The [guide, p. 44](https://archive.org/details/officialguideboo00centu/page/n51/mode/1up) shows the western portico, tall narrow windows in groups of three and four, lower lights and an octagonal crown with a projecting cornice and finial. The View Book, PDF page 63, corroborates the entrance arrangement. The April plan marks 40 feet at the main roof, 45 at the entrance and 60 at the center. The southern projection is marked as a basement, so the upper wall steps back to the inner line. The crown looks shallower in the rendered comparison than in the guide photograph. The model retains the plan heights. The terrace height, roof pitch, lantern profile, widths of the front columns and openings away from the photograph are estimates.

## Repeat the comparison

Camera coordinates are metres east and north in the scene frame. The angles and crop approximate the guide compositions and do not recover the original lens. The height is above local ground. Page counts in the PDF include the opening leaves.

| Guide photograph | PDF page | East | North | Yaw | Pitch | Height | Vertical field of view |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Adler, p. 43, top | 51 | 2474 | −2298 | 78° | 1.6° | 6 m | 20.5° |
| Field Museum, p. 43, bottom | 51 | 1795 | −2452 | 342° | 3° | 3 m | 44° |
| Shedd, p. 44, bottom | 52 | 1845 | −2275 | 39° | 0° | 8 m | 23° |

The renderer keeps the registered solids for picking and collision. Four reconstructed approaches extend beyond them. Each tread has a matching walk surface. The rise, run and landings are inferred from the photographs.

| Approach | Treads including landing | Rise | Projection from wall including landing |
| --- | ---: | ---: | ---: |
| Adler west | 13 | 1.94 m | 7.68 m |
| Field Museum south | 19 | 2.74 m | 8.80 m |
| Field Museum north | 19 | 2.74 m | 8.80 m |
| Shedd west | 24 | 3.58 m | 10.74 m |

On both graphics settings, a local probe sampled the 1933 terrain at every tread corner and cast a vertical ray through each of the 75 tread centers. The drawn and walkable heights agreed within 1 mm. The walker climbed each centerline, stopped against the registered building on the landing and returned to grade. The flanking stone cheeks are decorative. The porches, terraces and interiors beyond the solid footprint remain inaccessible.
