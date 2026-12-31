# Century of Progress, south grounds

The model homes through the South Entrance comprise 33 exterior groups in 85 parts. Each part records both local east and north in metres and a corresponding ring of original map pixels. Most heights follow April roof or wall annotations, with 10–13 feet allowed for small one-story stands of uncertain height. Colors, glazing patterns, trim, seating steps, roof profiles and door locations are interpretations. The plan predates opening day and the exhibits could change.

## Placement

The April 1933 Sanborn plan (`sanborn_1933_century_progress`, images 4 and 5) supplies the outlines. Use the full 6,342 by 7,605 scans with the origin at upper left. The existing `data/traces/century_progress_1933/registration.json` translates them by (19026, 37) and (25368, 63) pixels respectively, then applies its affine transform at 0.15238639 metres per pixel. In polygons crossing the join, negative x on image 5 continues onto image 4 at (x + 6342, y + 26). The transport wing splits directly on the join. Curves use sampled circles or simplified chords.

The 1.49 m landmark RMS describes the controls at the north end of the fair. The approach plotted at 31st Street falls 45.36 m from the extrapolated modern inland centerline. The [comparison with the Lake Survey](SOUTH-ACCESS.md) favors a registration error over a large bend. The fair plan and the approach retain separate controls.

## Evidence for the exteriors

The fair's [Official Guide, Book of the Fair](https://archive.org/details/officialguideboo00centu) supplements the plan. Page numbers below refer to printed pagination.

* **Model homes, pp. 69–72.** Keck’s House of Tomorrow uses twelve faces around the central mast, the ground-level hangar wing and a smaller solarium above the terrace. The circular marks on the plan supply centers and radii. The three levels step at approximately 10, 20 and 30 feet. The model includes the Florida Tropical House and the Owens-Illinois glass block garden pavilion. The latter uses the guide’s 50-foot shaft, compared with 60 feet on the plan. The T-shaped Home Planning Hall and an unnamed sample residence follow the insurance plan.
* **Maya Temple, p. 63.** A reproduction of part of the Nunnery at Uxmal. The insurance plan gives a terrace at 12 feet and a principal section at 40 feet. The photograph on p. 62 shows the broad northern steps, three bars on each handrail, deep door openings and raised panels above the cornice. The number of steps, door spacing and projecting blocks are estimates. Individual carvings are unresolved. Since T-4594 the upper walls follow the same plate more closely: a three-part moulding over the doors, a frieze with trellis panels and framed niches, a toothed cornice under a band that leans out, tall carved panels with crests over alternate doors, low crests over the others, and a carved stack at each corner. The terrace wall carries the plate's band of upright colonnettes and its three-bar rail. All of it is relief: bars, bosses and hooked blocks stand for the carving, and no mask or figure is modelled. The plate shows only the front; the mouldings and corner stacks are carried round the ends and back by inference, and the frieze there is left plain (L-1933-maya-frieze-4594). The [walkable stair](STAIRS.md) opens onto the terrace. The hall remains closed. Compare from E 2329, N −5264, yaw 155°, pitch 10°. Both booths along the 31st Street approach remain separate.
* **Automotive exhibits, pp. 51–52.** General Motors uses the guide's 177 feet for the tower and the April plan’s stepped roofs below. The plan marks the tower one foot lower. Chrysler includes the long terrace, circular hall around an open court and eight tall pylons in two groups at 100 and 116 feet.
* **Travel and Transport, pp. 45–47.** The circular hall uses the guide’s 125-foot roof level, compared with 126 feet on the plan. Twelve masts rise above the shallow suspended roof. The mast tops, cable angles and exterior trim are inferred from the period view. The attached gallery, high bay and connector use the plan. The Air Show Building, outdoor stage, stepped stands, two wings and comfort stations complete the mapped pageant area. The four-foot stage follows Sanborn. Seating heights are approximate.
* **South Entrance, image 5.** The concession row, booths, utility and comfort buildings, Domestic Animals hall, receiving shed, guard room and two gate ends use the plan. The modeled gate leaves an open lane. No freight platform, viaduct deck, interiors or working equipment is included.

* **[Outdoor Railroad Exhibition](RAIL-DISPLAY.md).** Five tracks and two platform roofs account for seven additional parts. The stairs at both ends connect the platforms to the grounds. The drawings and photographs leave the precise support spacing unresolved.

## Remaining evidence gaps

Several labels on the insurance plan describe lots or open attractions. The Pueblo, Ernest Thompson Seton and American Legion parcels, bus station, Pal-Waukee Airport, Goodyear, All Africa, National Poultry Council and Days of ’49 need stronger building evidence. The scan ends near the South Entrance. The approach to Oakwood extends beyond its coverage.

The guide’s foldout (scan leaf 8) identifies further exhibits. The [Whiting–Nash tower](NASH.md) (90) follows the plan on guide p. 221. Check Casino de Alex (106) and Advertising Cinema (107) against a later engineering plan first. Farther south, check the poultry exhibit (93), Days of ’49 (94), Great Beyond (96), Ukrainian Pavilion (97) and Mexican Village (100). In a trial affine fit, leaving out one common point at a time produced differences of roughly 5–15 m near the transport group and 22–122 m toward the gate. That uncertainty can exceed the width of individual buildings. These symbols remain leads for research.

## Checks

Using the scene, street ribbons and water mask for 1933, the southern groups clear the spawn, all anchors, other southern groups and mapped roads. The nearest mapped water is 7.35 m away. At eye level the two Jaunt headings meet the House of Tomorrow and Travel and Transport at approximately 31.0 m and 33.7 m. Both custom exteriors use one opaque mesh each. Full and Light tests checked finite positions, unit normals and ray hits. Triangle counts were 2,886 and 1,616 for the house, and 5,455 and 4,179 for the transport hall respectively. Those counts cover the bespoke meshes alone.

## Pedestrian surfaces

The [walk survey](../../../../data/traces/fairgrounds/1933/south-walks.json) records 96 lines and areas in local metres before clipping.

South grounds, April 1933 Sanborn images 4 and 5. Leif Eriksen Drive, the bus station return, 31st Street viaduct and two entrances give the alignments. The paired promenades follow the drive within the broad approach corridor.

The fair plan gives fronts, circles, stages, tracks, fences, lots and gardens. Curved terraces, forecourts, crossings, widths and secondary garden paths are reconstructions. Open space around the model homes, Chrysler demonstration field, transport displays and pageant stage is retained.

The [elevated approaches and Oakwood crossing](SOUTH-ACCESS.md) extend beyond the earlier gate walk. Their grades are reconstructed.

## Period views and planting

The [placement register](../../../../data/traces/fairgrounds/1933/south-details.json) lists 594 items. Each entry points to its reference by index, starting at zero.

- [1933 Official Guide, Home and Industrial Arts Group](https://archive.org/details/officialguideboo00centu/page/72/mode/1up) — The House of Tomorrow photograph on printed p. 72 looks across a low strip of planting toward the dark ground floor, outside stair and shaded middle floor. No tall specimen blocks this facade. The Florida and Masonite views show small shrubs and lightly crowned young trees.

- [1933 Official Guide, The Breathing Dome](https://archive.org/details/officialguideboo00centu/page/45/mode/1up) — The entrance photograph on printed p. 45 shows a broad open walk next to a long dense low planting, with slender, widely separated saplings silhouetted against the drum. The side gallery photograph on p. 46 shows projecting bands above a narrow grass verge and a young tree.

- [1933 Official Guide, The Chrysler Motors Building](https://archive.org/details/officialguideboo00centu/page/52/mode/1up) — The view on printed p. 52 looks along a straight narrow path, with low dark borders, toward tall parallel pylons. At right, a slender dark post carries three stacked, flared square shades.

- [1933 Official Guide, The General Motors Building](https://archive.org/details/officialguideboo00centu/page/51/mode/1up) — The view on printed p. 51 shows long, low, regularly trimmed planting in front of the showrooms and narrow upright shrubs at the smaller doorway. The adjoining text describes a formal garden surrounded by willows.

- [1933 Official Guide, A Fairyland of Flowers](https://archive.org/details/officialguideboo00centu/page/78/mode/1up) — Printed p. 78 describes the dahlia gardens around Home and Industrial Arts and the fair’s clipped lawns, shrub masses and transplanted maples, elms, lindens, horse chestnuts and Lombardy poplars. These are period planting descriptions rather than a tree inventory.

- [1933 Official Guide, Information Booths and concession register](https://archive.org/details/officialguideboo00centu/page/145/mode/1up) — Printed p. 145 places service booths at accessible points and concessions. The register on p. 185 records sandwich stands and shops throughout the grounds. These text sources establish uses. The shapes and precise sites of additional booths are estimated.

- [1933 Official Guide, A Corner of the Horticultural Area](https://archive.org/details/officialguideboo00centu/page/150/mode/1up) — Mario Scacheri’s photograph on printed p. 150 shows a mix of small deciduous trees with clear trunks, loose masses of shrubs and low plants along a garden path. Printed p. 80 mentions garden seats. The plant groupings and seats serve as analogues for paths farther south.

- [1933 Official Guide, The Glass Block Building](https://archive.org/details/officialguideboo00centu/page/70/mode/1up) — Printed p. 70 identifies Owens-Illinois as a landscape pavilion for the nurseries supplying the model home district. It displayed flowers, equipment and garden furniture. The low beds around this entrance are an interpretation.

- [Sanborn, A Century of Progress, April 1933](https://www.loc.gov/resource/g4104cm.g017901933/?sp=5) — Image 5 places concessions on the drive south of the Wings of a Century audience, and shows additional concession buildings at the South Entrance. These are already buildings in the scene. The smaller secondary stands face the same circulation route.

Period photographs from the exposition’s own guide inform tree scale, clipped garden beds, open views to entrances and the stacked-cap lighting profile. These monochrome views give neither a planting schedule nor a full lamp plan. The positions, colors and heights are visual estimates on the registered 1933 plan.

Low color beds and shrubs indicate the model home dahlia gardens. Trees in long beds by the dome reproduce the photographed rhythm. The deciduous form at General Motors stands in for willows. The conifer and upright forms represent narrow specimens, with species uncertain.

Street lights repeat the Chrysler lamp at intervals along the promenade. The benches, additional service stands and awnings illustrate the guide’s visitor services at likely stopping points. Each stand’s exact operator and appearance remain uncertain.

## House of Tomorrow

The [1933 Official Guide, printed p. 72](https://archive.org/details/officialguideboo00centu/page/72/mode/1up) shows an exterior stair at the left of Keck’s house, two bright ribbon windows on the dark ground floor, a recessed bay with diagonal bracing, and lowered shades across the front of the living floor. Above, a dark horizontal fascia separates the floor from a thin open rail and the smaller glazed solarium.

The exterior now follows those cues from the approach. The stair returns to the low wing. Its side landing, number of treads, exact orientation, brace depth, colors and glazing divisions are interpretations. The inset bay has an opaque back. The [exterior stair](STAIRS.md) and its landing give access to the hangar roof. The upper living floor remains closed.

The house remains one mesh. Full uses 2,836 triangles and Light uses 1,896. Both modes had finite positions, unit normals and a central Jaunt sightline striking the modeled recess at 32.44 m. The stair’s ground envelope clears the nearest added planting by 3 m. The separate Travel and Transport geometry is unchanged.

## Chrysler Motors Building exterior

The [1933 Official Guide, p. 52](https://archive.org/details/officialguideboo00centu/page/52/mode/1up) shows CHRYSLER and MOTORS lettering, groups of six narrow vertical fins and two bands of glazing on the circular showroom. The text describes the viewing terrace over the vehicle displays. [Sanborn, April 1933, image 4](https://www.loc.gov/resource/g4104cm.g017901933/?sp=4) supplies the annular footprint, open court and 100- and 116-foot pylons. The letter profiles, repeated signs on the opposite face, colors, rails, doors and canopy depths are reconstructed. To compare with the photograph, look north from the south walk at local east 2461.35 m, north −5568.28 m, yaw 344.79° and pitch +12.54°.

The straight walk in the foreground of page 52 now joins the gallery path to the promenade south of the showroom. From the comparison position it runs toward the gap between the fins. The 3.5 m width, low hedge interpretation of the dark borders and distance to the three-tier lamp on the right are estimates. The hedges stop before the crossing path. The guide does not establish the planting species or the paving color.

## General Motors showroom lettering

The [General Motors study](GM.md) compares the guide’s south approach with the night advertisement from the opposite end of the showroom. The latter shows a second entrance beyond WINTON ENGINES and TRUCKS. The model uses the guide’s 177-foot tower, three different alphabets for the roof, entrance and storefronts, and the April plan’s eight-foot glass sidelights over the assembly line.

The daylight comparison looks northeast from E 2492, N −5422.9 m at an eye height of 1.65 m, bearing 35.4°, pitch 20.7° and vertical field of view 44.7° in a 1.64 to 1 frame. The study lists the remaining differences and the measurements behind this camera placement.

## Home and Industrial Arts

See [Model homes and building exhibits](MODEL-HOMES.md) for the guide photographs, other period views, uncertainties and camera positions. Two tall evergreens at the entrance of Home Planning Hall follow the photograph on printed page 67. Their offsets are estimated outside the mapped building and entrance steps.


## The open field south of Travel and Transport (T-4435)

The round-4 audit asked to fill the bare field between the Illinois Central and Leif Eriksen Drive, south of Travel and Transport, only with what the April Sanborn plan shows. Image 5 (x 0-5200, y 4000-7605) draws there only dashed allotments, lettered NATIONAL POULTRY COUNCIL, DAYS OF '49 and MACHINERY DEMONSTRATION FIELD, with no building outline in them. Everything it does draw is already in the model: the toilets and transformer house, the Domestic Animals hall and the concession row. So the field is left open: nothing on the plan places a structure, and filling the allotments would be invention.
