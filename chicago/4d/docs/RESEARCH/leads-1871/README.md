# Chicago on 8 October 1871 · 21 picture leads · T-4474

The city inventory at `235fd0edcb` had 21 subjects with at least one photograph or illustration among their cited sources and no camera of their own. One already appears in a group comparison. Seven now have their own cameras, leaving 14 without a primary view. The comparisons led to changes in seven buildings. The scene stays on October 8, 1871.

## Revisions to the October scene

On LaSalle, the Bee Hive’s short side now faces the street. The Union National entrance faces diagonally across the corner above a stair. Exchange has a projecting portal. The Lind Block’s paired windows and stepped roofline follow the post-fire print. Republic Life has three dormers on each side of the central crown. Five windows span each upper floor of the Culver, Page & Hoyne front. Lettering follows the plates and cannot confirm occupancy on the morning of the fire.

At Clarke House the early photograph supports the plain west pediment, return trim and the shape of the south gable opening. The later survey supplies sash divisions, cupola detail and entrance proportions. Transferring those details back to the original site is an inference. The east portico remains in the model even though it is absent from the later elevation.

## Eight comparisons on seven subjects

Each link pairs the source on the left with the committed building on the right. The camera files in [data/reference_views](../../../data/reference_views/) give the projection, anchors and pixel residuals. Adjacent `.match.json` files give the differences. Fits to the engravings use reconstructed dimensions. A small residual measures agreement at those anchors alone. The printed perspectives and the exposure date of the house photograph leave substantial uncertainty.

The six [Andreas plates](../../../data/sources/assets/landmarks_1871_t4192/README.md) appeared in *History of Chicago*, volume 2, in 1885. Five illustrate buildings before the fire. The Lind plate shows the survivor after it. The prints can establish visible architectural features, with less certainty about tenants' signs on the day. Hue and unseen elevations remain reconstructed.

The level perspective fits constrain the eye to 0–10 m and solve the focal length, bearing, position and vertical principal point. Union and Bee Hive reach the lower eye limit, Culver and Clarke the upper. These are comparison viewpoints. The bounds and drawn vanishing lines prevent recovering literal camera positions. For the later measured elevation, use the printed width to simulate an orthographic projection.

| Subject and source | What the first comparison called for |
|---|---|
| [`lind_block_1871` · p. 753](../photo-match/lind_block_1871/andreas_p753-side-by-side.jpg) | Split the upper arches into pairs and reinstate the roof signs and the stepped pavilion head. Check sign dates separately from the surviving masonry. |
| [`exchange_bank_building_1871` · p. 619](../photo-match/exchange_bank_building_1871/andreas_p619-side-by-side.jpg) | Restore the projecting columned portal, horizontal stone courses and basement lettering. |
| [`union_national_bank_building_1871` · p. 620](../photo-match/union_national_bank_building_1871/andreas_p620-side-by-side.jpg) | Cut back the corner and lift the entrance above its flight of steps. The grouped windows and lettered crown belong on the diagonal. |
| [`bee_hive_bank_1871` · p. 628](../photo-match/bee_hive_bank_1871/andreas_p628-side-by-side.jpg) | Correct a width and depth reversal. The [builder](../downtown-1871-4192/build.py) originally distributed the bays across 12.4 m of a 24 m east face. The revised frontage measures 12.4 m, centred at no. 81. The camera already used the shorter frontage. |
| [`republic_life_building_1871` · p. 637](../photo-match/republic_life_building_1871/andreas_p637-side-by-side.jpg) | Rebuild the mansard around six arched dormers and a crowned centre. Check the extra bay on the far half. The street edge falls outside the crop. |
| [`culver_page_hoyne_building_1871` · p. 487](../photo-match/culver_page_hoyne_building_1871/andreas_p487-side-by-side.jpg) | Restore five lights on each upper floor, the crest and stacks, and both full-width tenant signs. |
| [`clarke_house_1871` · HABS IL-135-1](../photo-match/clarke_house_1871/habs_il135_1-side-by-side.jpg) | At the first site, keep the four west columns and broad steps. Restore the return of the entablature, the panelled parapet and the south gable light. |
| [`clarke_house_1871` · HABS sheet 2, east](../photo-match/clarke_house_1871/habs_il135_sheet2_east-side-by-side.jpg) | Check the low cupola against both views. Restore sash proportions and entrance detail using the survey. |

### Clarke House at the original site

The [two source images](../../../data/sources/assets/clarke_house_1871/README.md) describe different states. The west and south photograph predates the 1872 move. It places a picket fence, gate and planted foreground between the west portico and Michigan Avenue near Sixteenth. The [builder](../houses-1871-4195/build.py) assumes a position about 45 m south of Sixteenth and a wall setback of 8 m. The photograph cannot settle either distance.

HABS sheet 1 records wide stepped porticoes on both fronts. The photograph verifies four columns and a pediment on the west. The [1934–35 survey](../../../data/sources/habs_clarke_house_il_135_drawings.json) measured the house after both porticoes came off. Its east elevation checks the width, eaves, attic lights, chimneys and cupola. The east column count, 3 m projection and correspondence with the west remain inferred. Keep the 1871 porch in place when checking the later drawing.

## Fourteen remaining subjects

This is a triage of the cited source records. Where an existing building camera is available, use it to test the subject in context. A building comparison alone says little about the surrounding pavement or planting.

| Subject | Evidence and next comparison | Limit for 8 October |
|---|---|---|
| `court_house_square_1871` | [Lovejoy & Foster stereo, 1871](../../../data/reference_views/cook_county_court_house_1871/loc_1s12325.json) gives the Randolph fence, gate, lamps, steps and trees. Test the south side with [Andreas p. 65](../../../data/reference_views/cook_county_court_house_1871/andreas_p65.json). | The two views leave the western edge and exact tree positions uncertain. |
| `water_tower_grounds_1871` | Clark's 1869 photograph and Kurz's 1866–67 proposed works show open lawn and street edges. [LOC 1s12375](../../../data/reference_views/chicago_water_tower_1871/loc_1s12375.json) gives the west sightline across the burnt ground. | Kurz predates completion and the stereo follows the fire. The c. 1890 CHM ICHi-05902 image cannot date the railing or internal walks to 1871. |
| `pumping_works_grounds_1871` | Compare the open setback in Clark and Kurz to the surviving curb and fence in LOC 1s12374. [LOC 1s12375](../../../data/reference_views/chicago_pumping_station_1871/loc_1s12375.json) links the works and tower across Pine. | The tower occludes part of the works. Post-fire debris and the later CHM planting belong to their own dates. |
| `university_grounds_1871` | [UChicago apf2-05358](../../../data/reference_views/university_of_chicago_1871/uchicago_apf2_05358.json) sees the Cottage Grove pickets, trees and lawn. Compare path branches to engraving apf2-05353. | Neither source dates the exact planting or path network. The rear grounds remain unresolved. |
| `trinity_east_neighbour_1871` | [Andreas p. 670 group](../../../data/reference_views/trinity_west_neighbour_1871/andreas_p670.match.json) already includes the east house. Its roof and position behind the fence were reviewed with Trinity and the west block. | The group verdict covers the visible two-storey silhouette. Additional façade detail needs a closer view. |
| `st_ignatius_college_1871` | [Andreas p. 401](../../../data/sources/assets/landmarks_1871_t4005_west/andreas_1885_v2_p401_holy_family.jpg) shows the cupola, stair, mansard and arched bays beside Holy Family. Fit the centre first. | The 1874 church tower dates the view later. Separate the college's 1874 west addition before counting wings. |
| `great_central_depot_passenger_house_1871` | Andreas p. 128 shows a spired tower behind the shed in 1868. Davis's 1871 key 2 gives the relation of the long lettered range to the shed. Test a joint skyline from the lake. | The shed obscures much of the passenger house. Neither view resolves the full footprint, street frontage or openings. |
| `fort_wayne_freight_depot_south_1871` | [Jevne & Almini, 1866, p. 176 of scan](../../../data/reference_views/fort_wayne_freight_depot_north_1871/jevne_almini_p176.json) shows the northern river wall, door spacing and brackets. Sheahan's facing text gives two blocks. | The southern length is outside the frame. Repeating the northern pattern southward remains a reconstruction. |
| `illinois_central_land_department_1871` | Newberry, Clark's 1871 land office ruins. Check the standing brick end wall and hanging iron beams against the fire state. | The rubble supplies no intact façade, storey count or reliable footprint. |
| `st_josephs_church_1871` | Andreas p. 406, ruins at Chicago and Cass. Check porch arches, side openings and the Benedictine house against the surviving masonry. | The roof and intact upper profile require a standing view. |
| `lill_diversey_brewery_1871` | Andreas p. 743, ruined works. Test four- and five-storey wall runs against the 1868 Ruger outline and cupola. | The ruin cannot establish the intact roof or all lakeward sheds. |
| `chicago_times_building_1871` | Davis, *Harper's Weekly*, 21 October 1871, key 26. Use Nash's account to check the alley corner on Dearborn. | A keyed bird's-eye view is a location lead. Seek a street photograph for massing and bays. |
| `michigan_avenue_hotel_1871` | Davis key 23 and Andreas pp. 509, 740 place the surviving hotel at Congress. | A corner location and anecdote leave heights, frontage and materials unresolved. |
| `couch_tomb_1871` | Northwestern's 2007 record and HMDB 10664 describe the surviving north front, pilasters, marble panels, iron door and attic lettering. | Both image rights records require checking before reuse. Find a cleared view and earlier evidence of fencing and neighbouring graves. |

The waterworks sources are [Clark](../../../data/sources/newberry_clark_c1869_water_works.json), [Kurz](../../../data/sources/chm_kurz_1866_chicago_water_works_lithograph.json) and [CHM](../../../data/sources/chm_ichi_05902_water_tower_1890.json). Other shared records include [Davis's key](../../../data/sources/harpers_weekly_1871_davis_birds_eye_view.json) and [Andreas's North Division engravings](../../../data/sources/andreas_1885_v2_north_division_plates.json).
