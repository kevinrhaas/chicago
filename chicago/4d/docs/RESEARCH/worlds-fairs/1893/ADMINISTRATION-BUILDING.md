# Administration Building, Court of Honor

The outer corners read from the 5949 × 4338 [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) are recorded clockwise from the northwest pavilion in [the trace](terrain/administration-building.json). The four points use the same affine registration as [the water mask](terrain/field-notes.json). The 11 control points have a 7.31 m RMS residual. The largest of six independent checkpoint errors is 7.97 m. The registration supports a position on the fair plan, with several metres of uncertainty at an individual wall.

The four sides average 78.98 m. Squaring them about their centroid places the building at local east 4716.82 m and north −12043.24 m. The building's north axis bears 23.84° west of grid north. The four corner pavilions and square rotunda form one concave collision outline. Its nearest point is over 75 m from mapped water. A direct line from the Grand Basin west bank to the building stays on dry ground.

## Exterior

Flinn’s [Official Guide, printed pages 43–45](https://upload.wikimedia.org/wikipedia/commons/1/12/Official_guide_to_the_World%27s_Columbian_exposition_%28IA_officialguidetow00flin%29.pdf#page=49) supplies the 84-foot pavilions, 175-foot rotunda, two 65-foot stages, 30-foot drum, 120-foot dome diameter and 250-foot total height. The colonnade is 20 feet deep with 40-foot columns four feet across. Page 43 gives a 32-foot recess and page 45 a 50-foot entrance. The model uses the latter for the opening. The registered plan sets the pavilion setback.

The exterior drawing on page 44 shows the paired arched windows, recessed entrances, upper colonnade and profile of the gilded dome. The first pass repeats the visible bays on the other faces and simplifies the mouldings and drum panels. The gilding is attested. The precise plaster tones, roof curve, spacing of the ribs and subdivisions of the glazing are reconstructed. Simple crests stand for the sculptural groups. Flags are schematic. The [Western Union office](TELEGRAPH-OFFICE.md) opens off the eastern recess. The rest of the interior and the fountain remain open work.

## Measured on three plates

Plates 23, 25 and 33 of Official Views were fitted together against the surveyed plan, with the heights left free. The cameras, points, residuals and differences are in [the view record](../../../../data/traces/fairgrounds/1893/landmark-views/administration.json). Median errors are about 1 px in pictures 1,400 to 1,800 px wide. They give a dome **39.2 m across the gilt** and a crest **82.3 m** above the ground. The guide prints 120 ft (36.6 m) and 250 ft (76.2 m); other accounts give up to 264 ft (80.5 m). The model follows the photographs. The sculpture groups, entrance arches, coursing, inscription panels, parapets and flags were rebuilt to the outlines in the same plates. The west front and the modelling within each figure remain reconstructed.

## Reproduction

From the 4D root, run `python3 tools/build_fair_context_1893.py --check`. The compiler applies the terrain registration, checks the land and street clearances, and writes the building dimensions and walk boundary into the same context file as the fair approaches. The renderer loads its geometry only for this record. The ordinary arrival faces the dome. The Jaunt's Grand Basin stop retains its eastward view over the water.

## The Administration Building in the photographs

[Official Views, plate 23](https://commons.wikimedia.org/wiki/File:Administration_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_23.jpg) shows the roof against the sky. Broad ribs continue up into the truncated neck of the gilded dome. Three smaller fields divide each visible face. See the [comparison of plates 23, 25 and 33](COURT-ELEVATIONS.md#administration-building). Beneath them are garlands and a ring of round ornaments above a deep colonnade. A dark upper arcade stands behind light shafts with broad caps. A heavy transom divides each arched pavilion window. The photograph also shows low basement lights, horizontal courses at the corners, patterned parapets and flags. The guide’s elevation on printed page 44 helps interpret the entrance and returns.

The model keeps the registered four pavilions, square rotunda, footprint and bearing. The eight-sided exterior profile, spacing of the three fields per face, finials, corner caps, panel relief and glazing are reconstructed. Similar bays repeat around the unseen elevations. The inscription over the photographed entrance is read from plate 25, with two words of its third line supplied. The flags and pennants have approximate patterns and colors. They respond to the [scene wind](COURT-SURFACES.md). Gilding is documented, but the monochrome photograph cannot establish the exact colors. The telegraph office plan is an estimate. No water sculpture is included.

For a clear view, stand on the west promenade at local east 4817.28 m and north −12016.32 m. Face 255° with 16.8° upward pitch. This puts the visitor about 104 m from the center and keeps the basin behind the camera. The photograph was made farther away. This is a ground-level comparison of the same elevation.

The exterior uses one indexed mesh in each detail level. Full draws about 178,000 triangles and Light about 27,000. Light simplifies the window tracery, drum decoration, colonnade capitals and curvature. Both levels now use a procedural texture for the cast surfaces.
