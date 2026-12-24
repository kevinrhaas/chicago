# T-4484 · Paving, alarms and hydrants, 8 October 1871

[The T-4509 follow-up](../street-corners-1871-4509/README.md) revisits the eight missing hydrants, Lake and Market and station 272. The figures below describe the T-4484 comparison.

Run `python3 docs/RESEARCH/paving-hardware-1871-4484/check.py` from `chicago/4d` to list both end conditions for every outstanding paving entry and the evidence for each unplaced device. Distances are the minimum separation of named plan centrelines in metres. A small gap alone does not establish a junction. Of the 1,985 unnamed segments in the reviewed plan, 1,772 had unread lettering and 213 were reconstructed. Assigning names from the modern grid would conceal that distinction.

## Paving

The [Board of Public Works, Tenth Annual Report](https://archive.org/details/annualreportboa06workgoog), pp. 25–27, lists assessments for wooden blocks in the year ended 31 March 1871. The warrants establish the intended limits and material. They cannot establish completion, wear, repairs or the finish of a particular October block. The distances below measure the drawn streets. The [1871 Edwards directory](https://archive.org/details/edwardsannualdir141871chic) supplies the street guide, cited by headword and line in the archive text. The plan follows Mitchell 1870. The warrants and street guide were checked against the archive text. The box register was also checked on the page images.

| Warrant | Limits in the record | Finding |
|---|---|---|
| 1486 | W. Randolph, Halsted to Union Park | Southwestern Avenue meets Randolph at the park's eastern tip. See `union_park` in `data/context/1871/parks_1871.json` for the five boundaries. Two plan junctions 0.94 m apart represent the same approach. The last drawn segment stops short at the park. The warrant supports the same 1,319.0 m of wood block previously inferred from road width. |
| 1170 | W. Adams, Ashland to Robey | Edwards, “Ashland Av. (formerly Reuben)” (line 7587). The plan labels the old line South Reuben. Mitchell readings at (618.3, 2243.3) in `streets_1870_readings.json`. The 815.6 m previously drawn as dirt are now wood block. |
| 1492 | W. Washington, Ashland to Leavitt | Same entry, North Reuben on the plan, Mitchell reading (606.7, 1343.3). The 1,219.9 m previously drawn as dirt are now wood block. |
| 1118 and 1168 | S. Water, Michigan to Central, then Central 468 ft south of S. Water | Edwards, “Central Av.” (7776), “Water (S.)” (9072) and “Centre Av.” (7783). Central runs from the foot of South Water south to Randolph by the Illinois Central depot. Centre was Rucker in the West Division. The plan stops South Water at Michigan (1113.0, 1.6), with no Central Avenue. The 142.65 m offset cannot be transferred to Centre. |
| 1123 | Taylor, Clark to Wells | Edwards, “Taylor” (8901) and “Fifth Av.” (8083). Taylor went west from State to the river. Fifth, the old Wells south of the river, reached Taylor. The plan has only a 7.96 m South Division Taylor stub at Clark, ending 238.7 m from Fifth. The missing line also prevents placing alarm 26 at State. |

For the other entries, even historically supported alternative names need both limits. Elston Road (Edwards 8029) fails to meet Milwaukee in the drawn plan. Kankakee was South Park Avenue (8356), a different line from Park Avenue west of Ashland. No South Park line fixes the numbered streets or alarm 57. Canal Port and Morgan fall 10.7 m short even after unifying spelling. Keep lot lines, the canal or slip, the railroads and unconnected ends open until the underlying plan or a contemporary survey locates them.

### Changes elsewhere in the West Division

The citywide pavement allocation remains bounded by p. 37 of the report. The three recovered assessments reduce the number of unresolved lines from 33 to 30. West Adams and West Washington together gain 2,035.5 m of wood block. The same length of width-based allocation elsewhere in the West Division reverts to reconstructed dirt. The model draws 39,481.6 m of wood block in that division. The measured lengths are diagram lengths, subject to the accuracy of the period plan. The comparison checks the three corridors independently, then checks the complete city against every division’s wood and boulder allowance.

The changed allocation splits one extra section of West Chicago Avenue and joins two sections of West Division Street. This changes the numbers of 56 sidewalk fragments. Three endpoints differ by a millimetre from the preceding build. [The street planting script](../../../tools/lay_1871_street_furniture.py) uses the earlier numbers for its planting decisions on these same walks. Of 88,360 packed outer tree positions, one northing rounds a centimetre higher at E −3636 m. All tree species, sizes and variants are unchanged. The paving split preserves the positions of all 11,376 existing items and the six recovered boxes.

Street numbering uses a line fitted to the pavement segment endpoints. Refitting after the splits affected only West Chicago Avenue and West Division Street. At the 126 segment endpoints tested on those streets, raw estimates changed by less than 0.012 of a house number. At one shared endpoint on West Chicago Avenue (E −1667.2, N 1067 m), the estimate rounds to 287 instead of 286. Both are approximate. No surveyed address or rate changed.

## Street equipment

Edwards, “Fire Alarm and Police Telegraph”, pp. 34–35, gives a single location for each numbered station. Six junctions fell outside the simple easting and northing thresholds in `DIVISION_OK`. Each street pair has exactly one match including any division prefixes across the entire plan. The exception is restricted to those six stations and still requires a clear kerb. The junction comes from the directory, the chosen quadrant, offset and box form from the existing street dress reconstruction. No new liberty for other street names or other junctions is implied.

| Box | Directory reading | Text line | Local junction (east, north) |
|---:|---|---:|---|
| 49 | Archer Avenue and Halsted | 2449 | −741.4, −4382.8 |
| 51 | Archer Avenue and Main | 2450 | −1378.6, −4789.3 |
| 156 | Clybourn and Larrabee | 2671 | −427.2, 2193.5 |
| 173 | Larrabee and Centre | 2691 | −448.0, 3504.5 |
| 182 | Halsted and North Avenue | 2699 | −835.9, 2693.2 |
| 327 | Eighteenth and Lumber | 2610 | 95.6, −3221.7 |

The plan calls Archer Avenue Archer Road and Centre Street Center Street. The [page image](https://archive.org/download/edwardsannualdir141871chic/page/35.jpg) prints only “9.” between 48 and 51 for Archer and Halsted. The location is readable. The project's 49 is a restoration from the sequence. Below station 183 the directory says “Location of some of the boxes will be altered and 30 additional ones added in August.” The announcement gives no revised corners. Retain the listed sites as estimates for October 8 and omit the projected additions.

The March report lists hydrants by corner on pp. 79–85. Of the eight unplaced, Meridian and Union, La Salle and Locust, and Rush and Whiting have no plan junction. Five have no usable spot in the specified quadrant. Moving them across the road would change the evidence. Neither withdrawn tobacconist figure returns.

The recheck places 120 of the 171 transcribed boxes, up from 114. Of the other 51, 24 have two street names but no matching junction, 13 lack a named street line, 11 give a site instead of a usable corner and three lack a clear kerb at their building. The furniture count rises from 11,376 to 11,382. The 71 rendered hydrants include the reconstructed sample. The report counts 1,552 citywide in March, including 258 erected that year (pp. 8–9). The eight unresolved entries refer only to the project's selected list.

## Ground contact and comparisons

Run `node docs/RESEARCH/paving-hardware-1871-4484/contact.mjs` from `chicago/4d`. It checks all six new posts against the actual kerb geometry on Full and Light. At those walks, grade 3.38 m puts each post 0.15 m above the 3.23 m roadway. Kerb faces extend 0.02 m below road level to close the joint. Plank crossings are 0.04 m above the carriageway. These dimensions come from the model.

The same test loads both farm-box wagon meshes and places them at the midpoint of the first straight on William Hill's express route along Madison (903.965, −526.55). All four tyre bottoms agree with the roadway under their wheel centres within 1 mm in both models. The model's 1.21 m wheel track differs from the 1.52 m spacing of the painted rut centres. Dirt shows five to eight grooves per wheel, 25–55 mm wide before pixel rounding and offset by up to 150 mm with additional wander. They record no measured wagon passage. The planks repeat ten boards in 2.4 m with dark painted joints. Neither the seams nor the grooves change rolling height. Moving over a plank crossing, a moving turn, uneven mud and actual soil displacement remain outside this static test.

Local comparison cameras are in metres east and north. Eye height is 4.88 m on the scene datum (1.65 m above road) and aim height 4.19 m at the boxes or 3.23 m on the paving. Both render sizes use the same positions, 1280 × 800 Full at 54° and 390 × 780 Light at 64° vertical field. The camera is on the street side of the walk.

| Stand | Eye | Aim |
|---|---|---|
| 49 | −756.39, −4399.57 | −752.64, −4400.64 |
| 51 | −1369.50, −4789.90 | −1365.78, −4791.08 |
| 156 | −441.20, 2212.58 | −437.32, 2212.99 |
| 173 | −443.95, 3497.12 | −440.91, 3494.67 |
| 182 | −841.48, 2705.52 | −844.45, 2702.98 |
| 327 | 104.14, −3217.45 | 106.52, −3214.35 |
| Adams | −2741, −853 | −2735, −855 |
| Washington | −2915, −370 | −2909, −368 |
| Randolph | −1259, −261 | −1253, −259 |

Run `node docs/RESEARCH/paving-hardware-1871-4484/pairs.mjs /tmp/paving "$baseline"`, with `baseline` pointing to a separate copy of `chicago/4d` at `a45c420c17dcd69f0c88228ee88542856e2d384a`. The script loads each build’s emitted `streets.glb`, nearby street records and street furniture. It batches the street mesh by material and layer and calls [dressStreetSurfaces](../../../renderers/web/js/street-surfaces-1871.js) and [createStreetFurniture](../../../renderers/web/js/street-furniture.js) at both detail levels. This focused comparison uses plain ground, fixed light and dry conditions. Buildings, moving traffic and the rest of the city are omitted. File names give the detail level, station number or street and time of capture relative to the change.

At boxes 49, 51, 156, 173 and 182 the meeting street’s walk also extends under the post. The two ribbons have identical heights. At 327 the post stands on just one ribbon. [contact.mjs](contact.mjs) prints both IDs wherever they overlap. An early CPU preview interleaved two sets of seams on these corners because its depth buffer arbitrated between coplanar triangles. The web renderer batches both walks in one draw at order 10.3 with depth writes off. The later triangle covers the earlier one. [pairs.mjs](pairs.mjs) checks the actual material and batch for both builds and both detail levels. This leaves a join between two directions of planking, with the kerb and walk at the same height. The overlap in plan remains part of the city's construction.

The paving pairs compare the actual redistributed material budget. Wood blocks replace the dirt surface on Adams and Washington. Randolph keeps its prior wood surface. The report cannot settle how worn those blocks were on October 8.

## Paired views

| View | Desktop before | Desktop after | Phone before | Phone after |
|---|---|---|---|---|
| Adams | [before](views/full-Adams-before.jpg) | [after](views/full-Adams-after.jpg) | [before](views/light-Adams-before.jpg) | [after](views/light-Adams-after.jpg) |
| Washington | [before](views/full-Washington-before.jpg) | [after](views/full-Washington-after.jpg) | [before](views/light-Washington-before.jpg) | [after](views/light-Washington-after.jpg) |
| Randolph | [before](views/full-Randolph-before.jpg) | [after](views/full-Randolph-after.jpg) | [before](views/light-Randolph-before.jpg) | [after](views/light-Randolph-after.jpg) |
| 49 | [before](views/full-49-before.jpg) | [after](views/full-49-after.jpg) | [before](views/light-49-before.jpg) | [after](views/light-49-after.jpg) |
| 51 | [before](views/full-51-before.jpg) | [after](views/full-51-after.jpg) | [before](views/light-51-before.jpg) | [after](views/light-51-after.jpg) |
| 156 | [before](views/full-156-before.jpg) | [after](views/full-156-after.jpg) | [before](views/light-156-before.jpg) | [after](views/light-156-after.jpg) |
| 173 | [before](views/full-173-before.jpg) | [after](views/full-173-after.jpg) | [before](views/light-173-before.jpg) | [after](views/light-173-after.jpg) |
| 182 | [before](views/full-182-before.jpg) | [after](views/full-182-after.jpg) | [before](views/light-182-before.jpg) | [after](views/light-182-after.jpg) |
| 327 | [before](views/full-327-before.jpg) | [after](views/full-327-after.jpg) | [before](views/light-327-before.jpg) | [after](views/light-327-after.jpg) |

The station cameras are aimed at the proposed post locations. The corner joints, including the projecting ends of skewed walks, are present in both passes.
