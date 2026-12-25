# Hall of Science and Court of Honor

For the updated model, see [Science Bridge shops on the upper plan](SHOPS-NEXT.md).

## Plan and entrance

[Sanborn, April 1933, image 2](https://www.loc.gov/resource/g4104cm.g017901933/?sp=2) shows the Hall between the mainland drive and the lagoon. The pixels in `data/traces/century_progress_1933/hall_of_science.json` refer to the upper left of the 6,342 × 7,605 scan. The compiler adds the mosaic offset and uses the same similarity transform as the shoreline. The registration has a 1.49 m landmark RMS error. Intersections and corners within the line width are approximate.

The two 32-foot wings enclose the court on the north and south. The western hall carries a 60-foot exterior reading, with 45-foot shoulders and lower stepped roofs. The main floor terrace sits over a 14-foot circular base with an open central well. The 16-foot apron, rounded returns and west ramps are simplified into adjoining masses. The lower north annex takes the adjacent terrace scale. Those choices preserve the open side rather than covering the court with a collision box.

The dry [Jaunt stand](JAUNT-STOPS.md) at pixel (1000, 5000) doubles as the ordinary arrival. It faces southwest toward the tower. The mainland lagoon bank remains a separate destination. The original drive reaches the north approach. The final incline and steps lead up to the north landing. The longer raised approach and passage through the Hall remain outside this exterior pass.

## Height and color evidence

The [1933 Official Guide](https://archive.org/details/officialguideboo00centu) shows the Court of Honor and the north entrance on printed pages 21–22. Page 30 describes Paul Cret’s U-shaped plan and three-acre court. Pages 197–198 locate the carillon at the southwest corner and give a tower height of 176 feet. We use that overall figure (53.645 m). Sanborn also prints 125 feet next to the tower and distinguishes an upper part. The two figures may refer to different levels. The guide gives an interior height of 57 feet for the Great Hall.

The guide names blue and white on the north and south, red and white on the east. Its photographs suggest the blade-like corner piers, recessed belfry, stepped crown and patterned wall above the court. The paint tones, bay divisions, openings and tower proportions are reconstructed. Full adds mullions and small steps to the relief. Light keeps the profile and major bands. No scan pixels are used as textures.

The separate [Official Book of the Fair, an Introduction](https://archive.org/details/officialbookoffa00century), printed page 25, describes the pylons on the southern half of the circular terrace as 59 feet above the deck, with the wall set back. The count and spacing here are approximate. Page 26 shows the lagoon elevation. The advance description records the design, with the in-season guide used for the overall silhouette.

## Reproduction

Run `python3 tools/build_fair_context_1933.py --check` from the 4D root. The compiler verifies a connected plan on dry ground and a four-metre-wide clear walk through the court stand. The same footprint rings feed rendering, route heights, the map and walker collision. The Hall now uses two context meshes, including the [upper booth terrace](SHOPS-NEXT.md). Its scene-specific renderer loads only when the context names this building.

Run `node tools/test_hall_of_science_1933.mjs` for both detail tiers. The test loads the committed heightfield and context, checks the tower and entrance view, walks around the north wing to the Jaunt stop and tests both court walls. It also compares the entrance walk surfaces against the rendered mesh, climbs and descends each sector and the centre seam, and tests the well parapet at a sprint.

## Hall of Science exterior and carillon

The [1933 Official Guide](https://archive.org/details/officialguideboo00centu) supplies photographs keyed to the printed pages below.

- Page 21 shows narrow, forked relief repeated in vertical groups on the pale Great Hall wall. Two projecting blades cast shadows under the tower. Page 31 looks across the water and shows the spacing of the tall decorative panels above a long, dark horizontal opening.
- Page 22 shows the north approach with a broad central stair, a side railing, dark recesses and pale upright fins. Pages 27 and 79 show the deep eaves, narrow piers around the open belfry, three small projecting trays, stepped corner cap and thin finial.
- Pages 197–198 give a 176-foot tower at the southwest corner, steel frame and plywood construction, red and white on the east, and blue and white on the north and south. Painted surface panels and fine joints suggest that construction. The guide's distant views leave lettering unresolved. UIC 44 supplies the lettering on the court display.

The model retains the April Sanborn plan, mapped roof heights, existing terrace height and 176-foot limit including the mast. The guide photographs inform the relief shapes, carillon profile, pilasters, dark entrance strips and shallow canopies. The tower’s corner orientation, proportions within the overall height, panel count, colors, glazing, trim, stair count and rail heights are reconstructions. The walkable part of the north entrance occupies the same four terrace sectors as the rendered incline, twelve 18 cm steps and upper landing. The well parapet and outer rails bound this path. The remaining terrace and interiors stay closed.

The local Hall test passed in Full and Light with the garden scene. It checked the initial pick, map outlines, 312.1 m of dry walking, both wing collisions, maximum height and mesh limits. The single opaque mesh now contains 19,737 triangles in Full and 9,901 in Light. Separate WebGL renders checked the carillon from the arrival point with and without the cypresses, the Great Hall from across the court and the north approach.

## North entrance from the Avenue of Flags

[Official Guide, p. 22](https://archive.org/details/officialguideboo00centu/page/n29/mode/1up) and [Kaufmann & Fabry, UIC 50](https://collections.carli.illinois.edu/digital/collection/uic_cop/id/50) show the same group of visitors on the approach. The wider print reveals the small bars on the stepped towers. [UIC 1131](https://collections.carli.illinois.edu/digital/collection/uic_cop/id/1131), [1133](https://collections.carli.illinois.edu/digital/collection/uic_cop/id/1133) and [1135](https://collections.carli.illinois.edu/digital/collection/uic_cop/id/1135) show the entrance in March and April 1932. The empty approach makes it easier to count twelve fins and eleven recessed bays. The side views show glazing on both levels. The UIC images remain study references.

The [Official Book, p. 25](https://archive.org/details/officialbookoffa00century) gives 59 feet for the fins and 52 feet for the curved walls above the terrace. The model sets back the three overlapping wall returns within the [April Sanborn](https://www.loc.gov/resource/g4104cm.g017901933/?sp=2) terrace, exposing the full fins and doorways. The two stepped crowns rise an estimated 3.6 m above the fins, based on their relative heights in the front and side views. They are decorative parts of the mesh. The map, walking boundaries, central well and carillon height are unchanged.

[Newberry COP11, NBY 416377](https://commons.wikimedia.org/wiki/File:Hall_Of_Science-North_Entrance_(NBY_416377).jpg) shows the pale towers, stepped joints, red projecting hoods and blue recesses. Its catalog gives only the decade. The guide, p. 197, confirms the blue and white north elevation. Paint shades, joints, glazing divisions and lower door positions remain estimates. Only the final incline and stairs fit inside the existing terrace. The longer approach and foreground planting remain incomplete. The view from the avenue approximates the guide's framing, with more of the lower doors visible and less of the carillon above the fins.

In UIC 50 and 1133, the shoulders of the fins sweep back behind the narrow front faces. Two horizontal bars cross each dark recess. At street level, UIC 1131 and Newberry 416377 show a solid parapet stepping down toward the middle of the curve. Beyond the window banks, the model groups the doors in sets of two, six and two. The opposite side repeats the visible side. The depth of the recesses, the door widths and the hidden returns are estimates. The new relief leaves the walkable slopes and stairs in place.

## Reading the Avenue and court photographs

The [Official Guide, printed p. 17](https://archive.org/details/officialguideboo00centu/page/n24/mode/1up) shows six short triangular panels below a taller pointed shoulder on the nearest support. The dark lamps have closely spaced horizontal blades. Page 195 describes the flags as red with yellow borders. The [guide’s north entrance photograph](https://archive.org/details/officialguideboo00centu/page/n29/mode/1up) shows the same distant entrance fins, with dense foliage on either side of the open approach.

For a proportion check, use the 2059 × 3136 scan of p. 17. In a 450 × 1210 crop at (160, 1170), the nearest complete left pole reaches the point at (356, 60). The foot of its truss is level with about y = 1148. The hanging strip meets the shaft near y = 130 and y = 315. Its lower edge overlaps other foliage and fittings. The reconstruction attaches the fabric at 75.6% and 93.7% of the staff height and lets it fall to about one fifth of that height in still air. The 27 opposing pairs, 21 m height, pole taper, free hems, particular fittings and exact spacing remain estimates. The two bases of each assembly leave a clear central lane over 10 m wide. The visible cloth and its Full-detail shadow use the same gust clock.

In the [court view, printed p. 21](https://archive.org/details/officialguideboo00centu/page/n28/mode/1up), the carillon has a broad, horizontally jointed corner and narrow vertical ribs ending below an open top. The model leaves gaps beneath the cap, with a smaller dark core. The long strokes of the forked wall ornament stand proud of the short branches. Recessed surrounds and changes of glass tone suggest depth at the north entrance and court doors. The glazing stays opaque. No interior layout is inferred.

A young tree and low planting appear beside the gathering. The short seasonal borders by the rostrum and the south end of the avenue, flower colors, varying pot heights, curb profiles and exact location of the young tree are interpretive. They leave the walk centerlines open. The fine planting on elevated parapets remains unresolved.

## The Arcturus board on the rostrum

The [Official Guide, pp. 197–198](https://archive.org/details/officialguideboo00centu/page/n210/mode/1up) directs visitors to the electrical board in the middle of the inner terrace. Its demonstration explained how starlight had switched on the fair lights. The tall framed object in the [view across the court on p. 31](https://archive.org/details/officialguideboo00centu/page/n38/mode/1up) presents a pale face toward the lagoon. [UIC 45, Kaufmann & Fabry](https://collections.carli.illinois.edu/digital/collection/uic_cop/id/45) shows the opening ceremony from above the terrace, with the lagoon beyond the board. The display faced west toward the hall. The model preserves this orientation even though the empty reverse is what a walker first sees from the lawn.

[UIC 44, Museum of Science and Industry Library](https://collections.carli.illinois.edu/digital/collection/uic_cop/id/44) shows the other side. In the 603 × 750 study image the frame extends from about x 207 to 406 and y 45 to 519. The two flanking standards connect to it at three levels. A flight rises between the plinths to the opening beneath the display. WESTERN UNION heads a panel with paired signals for Yerkes, Urbana, Allegheny and Harvard. The lower map reads THE LIGHT OF ARCTURUS and 1893. The date recalls the earlier fair.

At an estimated 19 mm per image pixel the main frame measures about 3.8 × 9.0 m. Its cap stands 12.45 m above the reconstructed rostrum. This scale fits the terrace and keeps the top near the Great Hall roof in the long view. The photograph has perspective distortion. The structure's depth, precise setback, finishes and stair dimensions remain estimates. Full includes the lettering and a schematic diagram. Light retains the supports, display, indicators and pale reverse. The rooftop terrace remains closed. Neither a particular lighting sequence nor operation on July 1 is assumed.

Both UIC records belong to the Century of Progress records at the University of Illinois Chicago Library, Special Collections and University Archives (COP_17_0002_00023_016 and COP_17_0002_00023_017). The catalogue gives 1933–1934 for both. The opening view and the separate description in the 1933 guide support inclusion. The UIC photographs were consulted for study. No scan is embedded.

## The west face and the apron (T-4445)

The round-5 audit found 100 m of blank grey wall facing Leif Eriksen Drive. No photograph on file shows the west elevation, so it is dressed from the hall's own court face (L-1933-hall-west-face-4445): the forked red relief of the guide's p. 21 runs in 14 bays, 5.97 m apart, on the same northings as the court bays, in two rows on the west wing and one on the Great Hall. The apron and the seven west ramps take the circular terrace's motif on their drive side: three sky-blue reveals under an ivory parapet with a dark coping, a shade plinth, and pale pilasters under the relief bays (`apron()` in hall-of-science-1933.js).

The traced apron (terrace_base) stopped 1.5 to 1.9 m short of the west wing, a slot the April Sanborn does not draw, and a visitor pushed out of the hall could land in it. Its edge now runs 70 px under the wing, where it is hidden (L-1933-hall-apron-plan-4445). The blue sheen on the north ramp's apron in the audit's 10:30 view is the building's shadow under the sky's fill; it is gone by 15:00, so the material is left alone.

## The court as lawn (T-4591)

The round-7 audit found the Court of Honor "a vast white plaza". Two photographs in the [Official Guide](https://archive.org/details/officialguideboo00centu) (`century_of_progress_1933_official_guide`) say otherwise.

- [Printed p. 21](https://archive.org/details/officialguideboo00centu/page/n28/mode/1up), the opening-day crowd from the north wing. In the 2059 × 3136 scan, the crowd leaves a panel of turf open at about x 640–1340, y 2080–2230, below the terrace wall. Two or three young bare trees stand at its far end (x 900–1130, y 1830–2130) and a man walks across the grass (x 1110, y 2130). Rows of benches are set out beside it and dark clipped shrubs stand at the foot of the terrace stair (x 110–420, y 1700–1820).
- [Printed p. 31](https://archive.org/details/officialguideboo00centu/page/n38/mode/1up), the court from across the lagoon (the plate is printed sideways). The court floor between a low pale wall on the bank and the white terrace is dark turf. Three broad-crowned young trees with clear trunks stand left of the carillon, one near the middle and one to the right, a third to half the height of the Great Hall wall. Long grass fringes the waterline.
- [Printed p. 78](https://archive.org/details/officialguideboo00centu/page/n87/mode/1up): Vitale and Geiffert's planting was "twenty acres of smooth, hedge-bordered lawn studded with green and flowering shrubs"; the transplanted trees were "maples, elms, lindens, horsechestnuts, and lombardy poplars", all from Illinois "except the cedars"; the beds held heliotrope, geranium, marigold, petunia, snow-on-the-mountain, salvia, begonia, dusty miller and ageratum.

Neither photograph gives a plan of the court, and the April Sanborn draws none. The model keeps the walks it already had (the portico walk under the north wing, the carillon axis, the south wing walk, the waterside terrace) and a 12 m apron at the foot of the terrace, and leaves three panels between them as grass: 1,649 m² north of the axis, 2,210 m² south of it and 387 m² under the south wing, 4,246 m² of the 12,848 m² that were paved. Each panel has a clipped hedge 0.6 m high half a metre inside its edge. The young trees of p. 21 are three maples of 5 to 6.5 m at the terrace end of the north lawn; the trees of p. 31 are five elms of 7.4 to 8.8 m, three in the south lawn, one mid-court and one to the north; six more young maples fill the terrace end of the south lawn and the strip under the south wing. Six beds lie inside the hedges along the axis and the wing walks. The four evergreens of [p. 79](https://archive.org/details/officialguideboo00centu/page/n88/mode/1up) ("Cypresses and the Carillon") stood in tubs on the paving; they are planted in the north lawn now, where they still frame the carillon from the court stand. Three benches that would have stood on grass moved to the walks beside it. All of it is a liberty (L-1933-science-court-lawn-4591).

Not built: the low wall along the bank and the reeds at the waterline (p. 31), which belong to the shore; the opening-day benches; any sculpture or fountain, since neither photograph shows one in the court.

The panels are in `data/traces/fairgrounds/1933/lagoon-walks.json` (the court's paving is the old polygon less the three panels) and the planting in `lagoon-details.json`. The visitors' hand-surveyed walks that crossed the panels were withdrawn by `tools/fair_crowd_1933.mjs`, which lays the Saturday crowd on the walks that remain.

## Checks from the walk

In the 715 × 558 construction view UIC 1133, compare x 307–376, y 230–247. Thin upright bars interrupt the pale strip between the fin shoulders. The same pattern appears in UIC 50 near x 267–302, y 344–351. The reconstruction opens the roof rail across all eleven bays. The exact bar section, spacing and colors are inferred. Downstairs, Newberry 416377 shows horizontal metal rails at the doors. The sill and push bars now project from the glazing beside both ends of the stairs.

| View | East (m) | North (m) | Bearing | Pitch up |
| --- | ---: | ---: | ---: | ---: |
| North approach and rail openings | 1970.9 | −2884 | 180° | 10° |
| Lower terrace doors | 1998.2 | −2899 | 212° | 2° |
| Back of the Arcturus board | 2008 | −3042 | 270° | 17° |
| Oblique view across the rostrum | 2014 | −3033 | 257° | 13° |

These are dry walking positions with ordinary eye height in both detail settings. Run `node tools/test_science_views_1933.mjs` for both sides of the board, its supports, the four signal banks, the gaps under the rails and the lower doors. The separate hall test exercises the actual approach steps and visitor routes.
