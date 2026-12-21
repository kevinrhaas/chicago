# AI 3D pilot (not for the town)

Owner's pick, 2026-12-17 ("Both pilots"): can image-to-3D services raise Chicago 4D's
fidelity for single objects (hero props, carved ornament, furniture)? Five public-domain
period pictures go through TRELLIS.2 (Microsoft, MIT licence) and Tripo P2, both on fal,
for at most $5 at list price. The results are judged beside today's models.

Nothing here is a source. The pilot's own pictures (below) were never drawn in the town; the
period-furniture collection that grew out of it is (T-4449, see the end). Inputs:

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

## The period-furniture collection (T-4449, merged 2026-12-20)

Owner, 2026-12-18/19: a polished first collection for every era's rooms, run on our own L4
(`.github/workflows/chicago-4d-ai3d-l4.yml`, a request in `l4/jobs.json`; the per-batch lists
are kept as `l4/jobs-*.json`). Inputs: `inputs/1871`, `inputs/1904` (museum photographs, credited
in each `sources.json`; AI-drawn references under `ai/`, prompts in `ai/prompts.json`, drawn on
fal through `.github/workflows/chicago-4d-ai3d-pilot.yml` with a request in `make.json`). A run
commits its raw pieces to the pushed branch under `out/l4-<run>/`; that scratch output and the
request files are deleted before a merge (the workflows run only while a request file exists,
never on dev or main).

Wiring: `python3 tools/ai3d_pilot/wire_generated.py picks.json --era E` copies the chosen pieces to
`interiors/furniture/generated/<era>/` and adds their models to `interiors/furniture/models.json`;
then `python3 tools/stamp_furniture_media.py` names each one's object on the media host, and
`.github/workflows/chicago-4d-furniture-host.yml` uploads it there on the next push. The page
fetches the GLBs from the media host, never from the site (docs/SITE-BUDGET.md).

AI-drawn pieces are reconstructed, not evidence (docs/LIBERTIES.md L-furniture-collection-4449).

Licences: TRELLIS.2 is MIT (Microsoft). Its texture baking uses nvdiffrast (NVIDIA Source Code
License, non-commercial use; the owner accepted it "for now", 2026-12-18) and its image encoder is
DINOv3 (Meta's DINOv3 licence, accepted on Hugging Face). Museum photographs are public domain /
CC0 (Art Institute of Chicago, Metropolitan Museum Open Access, Smithsonian Open Access).
Held back: a Glessner wing chair and partners desk made for a future Glessner interior (their
kinds already have museum pieces in 1904).

## Filling the other four scene years

The [first Spot L4 run](https://github.com/kevinrhaas/chicago/actions/runs/50681065712)
used `l4/jobs-1812-1835-1893-1933.json`. It alternates years so partial results cover
all four. A [second Spot run](https://github.com/kevinrhaas/chicago/actions/runs/50708752270)
resumed the unfinished pieces. These two runs supplied 32 models. Review excluded
cabinet_met1083 and sideboard_d1933. A further gltf-transform simplify pass
(ratio 0.75, error 0.008) brought footstool_met3790 within the size budget.

The 78 checked cutouts are in `inputs/<year>/`. Museum entries include the
Met collection link, public-domain status, accession, date and measured height in
`sources.json`. The `ai/` subdirectories hold reconstructed designs. The
[drawings run](https://github.com/kevinrhaas/chicago/actions/runs/50678394075)
used fal-ai/flux/dev, with the scene year as seed. The prompt files also include two
unused designs, the 1812 washstand and 1893 wall clock.

The automatic push workflow tries standard provisioning first. For a Spot-only run,
stage the request on a separate scratch branch without triggering that push workflow,
then dispatch `chicago-4d-ai3d-l4.yml` there with `provisioning=SPOT`.
Keep request files and scratch outputs off the integration branch.

After review, run `wire_generated.py picks.json --era YEAR --scene` once per year.
This confines the replacement to that scene. The fallback for 1933 borrows a simple
shape from the last dated model for the kind. Its appearance can differ substantially,
especially for the console radio and refrigerator. The new collections do not add
historical placements. Finish with `python3 tools/stamp_furniture_media.py` and
`node tools/architecture_thumbs.mjs` from the 4D directory.

The [standard L4 batch](https://github.com/kevinrhaas/chicago/actions/runs/50740627510)
finished another 43 pieces on a single machine. sewing_basket_d1835 received the
same additional simplification as footstool_met3790. Review set the reconstructed
wood box to 32 cm high and the basket to 25 cm for the viewer. The batch manifest
records the original processing heights. Names in the viewer describe the visible
objects, even when the nearest simple shape has an older name.

The [five-piece retry](https://github.com/kevinrhaas/chicago/actions/runs/50791145338)
used the second manifest (`*-r2.json`). The clock, dresser and writing desk had
run out of GPU memory and finished at 512. The new sideboard replaced the open-backed
version. The second Met cabinet still had a distorted back, so neither cabinet study
is in the collection.

Of the 77 accepted pieces, 28 are from Met photographs and 49 from generated
drawings. The 1893 and 1933 sets are available to review independently of room plans.
