# Administration Building, Court of Honor

The outer corners read from the 5949 × 4338 [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) are recorded clockwise from the northwest pavilion in [the trace](terrain/administration-building.json). The four points use the same affine registration as [the water mask](terrain/field-notes.json). The 11 control points have a 7.31 m RMS residual. The largest of six independent checkpoint errors is 7.97 m. The registration supports a position on the fair plan, with several metres of uncertainty at an individual wall.

The four sides average 78.98 m. Squaring them about their centroid places the building at local east 4716.82 m and north −12043.24 m. The building's north axis bears 23.84° west of grid north. The four corner pavilions and square rotunda form one concave collision outline. Its nearest point is over 75 m from mapped water. A direct line from the Grand Basin west bank to the building stays on dry ground.

## Exterior

Flinn’s [Official Guide, printed pages 43–45](https://upload.wikimedia.org/wikipedia/commons/1/12/Official_guide_to_the_World%27s_Columbian_exposition_%28IA_officialguidetow00flin%29.pdf#page=49) supplies the 84-foot pavilions, 175-foot rotunda, two 65-foot stages, 30-foot drum, 120-foot dome diameter and 250-foot total height. The colonnade is 20 feet deep with 40-foot columns four feet across. Page 43 gives a 32-foot recess and page 45 a 50-foot entrance. The model uses the latter for the opening. The registered plan sets the pavilion setback.

The exterior drawing on page 44 shows the paired arched windows, recessed entrances, upper colonnade and profile of the gilded dome. The first pass repeats the visible bays on the other faces and simplifies the mouldings and drum panels. The gilding is attested. The precise plaster tones, roof curve, spacing of the ribs and subdivisions of the glazing are reconstructed. Sculptural groups, flags, interior rooms and the surrounding fountain are outside this exterior pass.

## Reproduction

From the 4D root, run `python3 tools/build_fair_context_1893.py --check`. The compiler applies the terrain registration, checks the land and street clearances, and writes the building dimensions and walk boundary into the same context file as the fair approaches. The renderer loads its geometry only for this record. The ordinary arrival faces the dome. The Jaunt's Grand Basin stop retains its eastward view over the water.
