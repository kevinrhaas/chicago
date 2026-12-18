# AI 3D pilot (not for the town)

Owner's pick, 2026-12-17 ("Both pilots"): can image-to-3D services raise Chicago 4D's
fidelity for single objects (hero props, carved ornament, furniture)? Five public-domain
period pictures go through TRELLIS.2 (Microsoft, MIT licence) and Tripo P2, both on fal,
for at most $5 at list price. The results are judged beside today's models.

Nothing here is a source, nothing here is drawn in the town, and this folder is not
meant to merge. Inputs:

| file | picture | rights |
|---|---|---|
| steam_fire_engine_loc_3a14660.jpg | Library of Congress 3a14660 (steam fire engine) | no known restrictions |
| horse_car_hartford_loc_3a44724.jpg | Library of Congress 3a44724 (horse car) | no known restrictions |
| brougham_highsmith_69901.jpg | Carol M. Highsmith Archive, LOC 69901 (brougham) | public domain (Highsmith gift) |
| water_tower_habs_il1041_01.jpg | Historic American Buildings Survey photograph, Chicago Water Tower (HABS IL-104) | public domain (HABS) |
| crosbys_opera_house_carbutt_139_crop.jpg | Carbutt stereo 139, crop of Crosby's front | public domain (pre-1900) |

Run: change make.json on a branch; `.github/workflows/chicago-4d-ai3d-pilot.yml` does the rest.

## Furniture pilot (owner, 2026-12-18)

Five museum pieces photographed alone, background cut out (rembg isnet-general-use, alpha
made binary, stray bits dropped; the table's glossy top had a gallery frame reflected in it,
painted dark), then TRELLIS.2:

| file | object | rights |
|---|---|---|
| side_chair_meeks_aic_36520.png | Side chair, J. & J. W. Meeks, 1856-65, Art Institute of Chicago 36520 | CC0 (AIC public domain) |
| sofa_meeks_aic_36230.png | Sofa, J. & J. W. Meeks, 1856-65, AIC 36230 | CC0 |
| center_table_hutchings_aic_102294.png | Center table, E. W. Hutchings, 1869, AIC 102294 | CC0 |
| lamp_sandwich_aic_131880.png | Double-plated lamp, Boston and Sandwich Glass Co., c. 1865, AIC 131880 | CC0 |
| stove_wilson_met_3834.png | Stove ("Wilson's Patent"), 19th c., Metropolitan Museum 3834 | CC0 (Met Open Access) |
