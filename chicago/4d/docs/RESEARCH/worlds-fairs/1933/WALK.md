# Walking through the 1933 fair

These close views show the reconstructed models in controlled daylight. The original plates and their credits are in [the photographic comparisons](PHOTOS.md). The foliage, individual flower positions, flag motions and physical finishes are estimates.

## Flags in the wind

| One wind setting | Changing direction |
| --- | --- |
| ![Flag study at rest](details/calm.png) | ![Same cloth responding to the wind](details/windy.png) |

There are 98 flags and banners beside the walks and 67 at the buildings and rides. Cloth at the pole stays fixed. A gust travels up the avenue with the same changing wind used for the vegetation. The framework supports the sloping staff on the Avenue of Flags. U.S. flags carry 48 stars, with the earlier 15-star, 15-stripe design at the replica Fort Dearborn. Two tricolours bearing the Savoy shield flank the entrance to the [Italian Pavilion](INTERNATIONAL.md#italy). The wind on an individual visit is a simulation. Reduced motion holds the flags in place.

## Street-level paving

| Earlier model | Revised surface |
| --- | --- |
| ![Midway paving before](details/mid-before.jpg) | ![Midway paving with aggregate and filtered joints](details/mid-after.jpg) |
| ![Road before](details/road-before.jpg) | ![Road with roughness, aggregate and wear](details/road-after.jpg) |

See the [paving records](PHOTOS.md#street-level-paving) for the distinction between the documented courts and estimated joints. The 1933 walk uses the project’s existing materials for aggregate, asphalt and cement. Wall finishes combine painted panels, plaster, stone, timber, rock, roofing, glazing, metal, shingles and scenic paint. [Poly Haven’s White Stucco](https://polyhaven.com/a/white_stucco) supplies the plaster grain and slope. Boards, stone, shingles, metal and aggregate reuse the [photographed material library](../../../../tools/photo_1871_textures.py). These are modern CC0 samples. The color, use of each sample, weathering and texture scales on the fair structures are reconstructions.

At the [ride stands](STALLS.md#between-the-bus-station-and-the-rides), a paved apron now connects the east walk by Flying Turns to the promenade. [Newberry 417520](https://kevinrhaas.github.io/chicago-images/fair-1933/files/nby-417520.jpg) shows people crossing the open ground between the rides on Sanborn sheet 3. The paving edges and finish are estimates. The [steps at Lindy Loop and the incline at Bozo](RIDES.md#lindy-loop-and-bozo) both lead to a platform rail. The walk behind Flying Turns curves around the wooden chute. Heydey, The Barrels and the crowd are still missing.

At walking height, plaster grain now varies across long walls. The renderer shifts the sampling position on the existing stucco scan and holds panel joints in place. It uses the same number of texture samples.

### Round 7 surfaces (T-4571)

The round-7 audit walked up to the walls and found that plaster "smears into long streaks close up" (the Sears wall, the Pabst Casino's curved front, a Midway wall). The cause was in the renderer, not in a finish: the grain was laid out from each corner's shading normal, and since round walls were given smoothed normals the three corners of one triangle disagreed. Each face now carries its own flat frame (its facing in 256 compass steps and its tilt), the same at all three corners, so the grain holds its scale on flat and round walls alike. A wall's second axis is exactly plumb, so courses and sheet joints stay level round a drum; each facet of a drum still starts its own run along the wall.

Other changes from the same audit, all estimates with no new source ([LIBERTIES](../../../LIBERTIES.md): L-1933-fair-finishes-4571, L-1933-ground-surfaces-4571):

- **Cement and asphalt.** The long wavy dark lines on the plazas and the Midway are gone. Cement shows tooled joints, 2 m one way and 4 m the other (the module the walks' relief map already had), and each flag is a slightly different pour; this is drawn on the phone's tier too. Cut-in repair patches no longer appear in cement. Asphalt keeps a few short, straight hairlines in some stretches.
- **Glass by day.** Panes hold the sky: pale toward the horizon, bluer overhead, the ground's tone where a pane looks down, stronger the flatter the view, and present in shade. The Pabst Casino's windows and Time-Fortune's end shop windows, which were lit as glass at night and painted board by day, are glass by day as well.
- **The Illinois Central bed.** The ties sit in crushed stone drawn stone by stone from one seeded roll, darker between the rails and rusty beside them, in place of a short repeating pattern.
- **The Seminole Village front.** Its thatched screens read as narrow fronds running down the screen, and its painted banners as scenic paint, in place of one long plank.
- **The railways' own kit and the south approach.** The Illinois Central electrics, the elevated's viaducts, stations and cars and the Cermak motor coach are steel with timber decks, seats and sashes; the south approach bridge is concrete with cut-stone trim. They had fallen to painted wallboard.

Doors that opened straight onto lawn now have a walk (T-4435). Every building gets a 1.8 m apron; beyond it, a door of the North Beach dressing rooms, Enchanted Island, Travel and Transport, the pageant's toilets, south stage and grandstand or the air show building that faces grass gets a straight 2.4 m footway to the nearest mapped walk, where one lies within 22 m and the line crosses no other building or water (`door_walks`, tools/fair_walks.py; L-1933-door-walks-4435). The Pabst Casino has no walk within reach, most of Travel and Transport's east lawn lies 34 to 46 m from one, and the Electrical Group's shoreline radio booths stand on the bank's slope, where the walks are kept off: those are not linked. The Boy Scouts' tents lose their aprons and stand on the camp's grass.

The banners on the Avenue of Flags no longer end in a ragged red-and-yellow smear: their gold hem now begins at a straight line, and the cloth's painted fraying is not sampled under it (fair-flags-1933.js).

### The lagoon terrace

![Scalloped parasols, decking and the short flight between dining levels](details/parasols.jpg)

Look along the [Time–Fortune reading terrace](TIME-FORTUNE.md) from the north. The yellow and black panels dip between the parasol ribs. The valance has a bound edge. The bindings, furniture details, wood grain and individual strokes of paint are estimates. The small murals on the open books at right still show broad shapes. The original figures have yet to be identified.

## Trees beside the walks

| Avenue trees | Potted cypresses |
| --- | --- |
| ![Tall street trees](details/full-elms.jpg) | ![Cypress and tub](details/full-cypress.jpg) |
| ![Bark at eye level](details/full-bark.jpg) | ![Florida Show palm](details/full-palm.jpg) |

Of the 449 individual planted trees, 130 are drawn as elms, 226 as other deciduous trees, 64 as poplars, 23 as conifers and six as potted cypresses. The reconstruction reuses the existing Chicago tree models, bark and foliage. The [Florida Show postcard](https://kevinrhaas.github.io/chicago-images/fair-1933/files/nby-417576.jpg) also places palms beside the attraction. Two are modeled on the display itself. The far palm’s location is uncertain. At grazing angles, some of the smaller clusters on distant trees can appear separated from the branches.

## Gardens at the 1933 fair

The [Official Guide, p. 78](https://archive.org/details/officialguideboo00centu/page/n87/mode/1up) describes 24,000 square feet of flowerbeds and names nine bedding plants including petunias, marigolds and geraniums. It places gladioli along a thousand-foot walk from Science to Religion and at both Sixteenth Street bridge approaches. It places dahlias near Home and Industrial Arts and peonies by the Lincoln Group. The [garden account, pp. 80–81](https://archive.org/details/officialguideboo00centu/page/n89/mode/2up) describes the rose collection and a memorial bush for Mayor Cermak. The [itinerary, p. 216](https://archive.org/details/officialguideboo00centu/page/n229/mode/1up) lists the Century of Progress Rose Garden among the outdoor gardens behind Horticulture.

The 123 pre-existing beds retain their locations, dimensions and main colors. Twenty use gladiolus spikes, 19 use dahlia rays, 11 use peony blooms and eight use roses. The 65 other beds use a petunia-like annual. The guide does not fix the contents of individual beds, the cultivars, the number of plants in bloom or the position of the memorial rose. The modeled beds show a selection from the season. The numbers describe this reconstruction.

Potted plants appear beside the steps in the [Belgian Village photograph, p. 125](https://archive.org/details/officialguideboo00centu/page/n136/mode/1up). The 102 mapped planter sites now use 71 fluted terracotta pots and 31 pale pedestal bowls. The materials, raised fan motifs and cascading flowers are interpretations. No new sites have been added.

| Fluted terracotta | Pedestal bowl |
| --- | --- |
| ![Pot with trailing stems](details/pot.jpg) | ![Flowering bowl](details/bowl.jpg) |
| ![Rose bed](details/rose.jpg) | ![Gladioli](details/spike.jpg) |

### Low planting at the 1933 fair

All 186 shrub positions and 82 hedge runs retain the centre and nominal height. The hedges follow the orientation and planting width from the published 1933 furnishing rows. Leaf shape and colour, the clipping profile and the undergrowth are garden interpretations. The data has no separate lawn rows. Grass tufts are confined to the foot of the plantings.

A rounded, shaded mass and a dark soil edge keep their outline at a distance. The surface repeats leaf detail in metres, so the longest hedges, up to 64.8 m, use the same scale of foliage as the shortest. Nearer the ground, mixed green sprays emerge in loose crowns on shrubs and in clipped bands along hedges. New tips and darker, cooler undersides share the city's two-sided leaf lighting. The leaf patterns are generated in memory and need no image download.

On the clipped borders near Sears and the Italian Pavilion, 66 leaf-covered faces fill gaps where the plain core showed through. Each replaces a spray of the same triangle count. Bent midribs, paired veins and alternating tips break up the outlines without extra draws.

In Full, detailed shoots appear within 32 m. In Light, the radius is 17 m and fewer sprays are drawn. The core remains to 175 m in Full or 115 m in Light, plus a half-width allowance. Both tiers use at most four instanced draws for the ground planting, plus the shared contact shades. Shadow casting is confined to the Full core.

The Horticultural Building contributes 30 clipped crowns separately, on the sill beds and at its entrance. Their outlines follow the facade planters, with inferred profiles based on the 1933 guide, pp. 80–81, and *Official View Book*, leaf 52. Those views are illustrations. The grilles and clipped mass remain in the architectural batch. One additional instanced draw places leafy sprays at the actual box heights, within 56 m in Full or 31 m in Light. These use the same leaf atlas and material as the shrubs. The wing view was taken at E 2335.4, N −3446.3, looking toward E 2343.15, N −3444.5 at 3.1 m, the camera 1.65 m above grade.

The standalone test sampled every record at 1.65 m above a synthetic slope in each tier, checked all vertex and transform data for finite values, checked the initial count and after a move well outside the district, and returned to the fair. The sampled peaks were 77,440 submitted planting triangles in Full and 31,620 in Light. The studio view uses existing rows near E 1938, N −2523, with a plain floor and a camera placed at E 1934.5, N −2522.6, height 1.65 m and a 45° vertical field of view.

| Planted border | Horticultural Building |
| --- | --- |
| ![Hedges and shrubs](details/site.jpg) | ![Topiary above the wing](details/wing.jpg) |

## Stairs and terraces

The collision map distinguishes the open stair and landing from the walls behind them. The steps use the same height for drawing and walking. Narrow treads subdivide long strides. At guarded sides a visitor can walk down the stairs without stepping through the railing or falling off the top.

* [Hall of Science](HALL-OF-SCIENCE.md) includes the incline, twelve risers and landing at the north approach.
* [Island and southern exhibits](STAIRS.md) include the Maya terrace, Jehol veranda and the hangar at the House of Tomorrow.
* The Administration Building has a single shallow step under three entrances. The Sears incline leads into three recessed doorways. The Florida Tropical House has a low portico and a tiled loggia.
* [Pageant](PAGEANT.md) has three stepped aisles. The [Indiana cabin](LINCOLN.md) has an open porch.
* The [Time–Fortune terraces](TIME-FORTUNE.md) have two flights between the tables and lagoon. The [Railroad Exhibition](RAIL-DISPLAY.md) has two open platforms and stairs at both ends.
* The Field Museum, Shedd Aquarium and Adler Planetarium approaches are checked to the upper landing and back. At the Field Museum and Shedd the landing continues between the stone columns to the bronze doors.

The depth of the landings and the layout of the steps are estimates. All entries stop at the exterior. Soldier Field seating rows, the Pageant stage and the Dance Ship decks have no modeled access flights.

## Repeating the checks

From `chicago/4d`, run `node tools/test_fair_districts.mjs` for both detail settings. The walking tests are `test_hall_of_science_1933.mjs`, `test_island_stairs_1933.mjs`, `test_fair_west_steps_1933.mjs` and `test_rail_display_1933.mjs` in `tools/`. Run each with Node. Use `test_fair_trees_1933.mjs` for the planting count, and `test_fair_flags_1933.mjs` and `test_fair_flags_webgl_1933.cjs` for the cloth, camera jumps and wind. Run `node tools/test_fair_materials_1933.cjs` to load all ten surface layers with the 256 and 512 pixel scans. The material and WebGL tests use Playwright and Chromium.
