# Illinois State Building on July 1, 1893

## South entrance from the pond

Stand at east 4388.60 m, north −11004 m on the Illinois entrance path and look north, pitched up 19°. Move forward along the path to north −10978 m for the lettering and steps.

[Official Views, plate 47](https://commons.wikimedia.org/wiki/File:The_Illinois_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_47.jpg) resolves **ILLINOIS STATE BUILDING** between the three groups of tall windows and the semicircular lights above them. The enlargement also shows the dentils, the open balustrade along the roof and the triangular pediments under the flared turret caps. Small urns stand on narrow stems at the top of both caps.

[Flinn’s Official Guide, p. 151](https://archive.org/download/officialguidetow00flin/page/151.jpg) puts the building on a four-foot terrace. The photograph shows the steps below the central door. The previous model put steps on top of an uninterrupted terrace wall. The seven reconstructed risers now ascend from the lawn to the sill, all inside the surveyed south projection. Trees hide the ends of the flight. Its full width, tread count, subdivisions of the doors and placement of individual letters are estimates. The visitor boundary still follows the outside of the terrace.

## East end and dome

Stand at east 4469.08 m, north −10922.47 m on the Illinois east walk and face 302.2°, pitched up 28°. The deep arch above the terminal entrance has four concentric lips, with the wing cornice set behind the fanlight. [C. D. Arnold, southeast lawn view 72](https://commons.wikimedia.org/wiki/File:World_Columbian_Exposition_1893_Views_by_CD_Arnold_0072_(cropped).jpg) shows the stepped arch and paired sets of three tall windows along the return of the south projection. [Shepp, p. 375](https://archive.org/download/sheppsworldsfair00shep_0/page/375.jpg) shows two oval lights facing the pond at the east end of the clerestory and four around the corner. Their sizes, the hidden west return and the arch depths are inferred.

Compare the drum with [plate 47](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_47) and the [lagoon view](https://commons.wikimedia.org/wiki/File:Illinois_Building_(3409425535).jpg). The columns form pairs under the ribs. Two horizontal bars cross the dark panels of the dome. Raised ribs resume above the projecting rim and converge below the smaller lantern. The 16 divisions, eight lantern lights, cross sections of the ribs, drop ornaments, glazing and colors are interpretations. The [Liberty Brand stereograph](https://www.loc.gov/pictures/item/2017651051/) helps locate the dome above the bridge. Its 1893–94 date cannot establish the flags on July 1. The model keeps the bare staffs in Arnold’s view.

## Comparison limits

The isolated WebGL comparison with Arnold 72 uses the existing [Illinois camera](../../../../data/traces/fairgrounds/1893/sightlines.json). The photograph places the lantern finial at row 132 in the 1280 × 788 reference. The projection still puts it about 19 pixels lower. The 72-foot dome diameter, 175-foot lantern base and 200-foot height follow the guide. The model retains the 60.96 m finial and treats the mast as additional height. The photograph does not resolve the conflict between the guide and a single camera fit.

Run `node tools/test_illinois_views_1893.mjs` to check visible geometry, all seven treads, the name, the terminal fanlight, both urns, the columns and the lantern in Full and Light. The test retains the original footprint and checks each sampled surface still selects `illinois_building`.
