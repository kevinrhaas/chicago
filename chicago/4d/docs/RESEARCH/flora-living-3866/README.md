# Living flora: coverage and first integration

T-3866, owner request of 29 November 2026. Audit baseline Dev `465e548de4b47658b88e563a9ebed78e27b690a9`; this candidate is based on Dev `79c238dca750617a1d262f6354346f6c4f2f165d`. Prior tree batch PR #2443 is already merged. The four supported scene years are 1812, 1835, 1871 and 1904. This is a visible planting/motion/season batch, not certification of photorealism or completion of the citywide historical placement audit.

## Coverage inventory

| Year | Existing flora routes | First-batch responsibility |
|---|---|---|
| 1812 | Prairie, sand prairie, marsh, sedges/reeds/rushes/cattails, floating mats, wet woodland, riverbank timber, planted trees/shrubs, 14 household/company gardens and fields | Crops and canes join the shared gust. Wild woody climbers follow seasonal leaf growth and loss. Existing seasonal sowing/harvest recipes and dated woody crowns remain. |
| 1835 | The same natural communities, town remnant/ruderal vegetation, orchard/company garden trees, dooryard planting, 89 crop gardens | Preserve every existing planting, add the missing bounded Wabansia doctor's garden, and apply the same crop-wind and seasonal climber rules. |
| 1871 | Street and accepted ground trees; 3,543 context stems handed into that same grown-tree renderer | Correct world wind direction across yaw/scale while preserving all 807 street-tree clearance moves and all accepted Huntoon planting. The existing mapped fire clock burns these trees and resets them before the fire. |
| 1904 | Parkway/pictured/context trees, 150 front lots and 141 back lots: shrubs, trees, creeper, bedding, kitchen crops, lawns | Existing backyard crop rows use the shared crop grower and gust. Seasonal ornamental planting keeps its own recipes. Grown tree/shrub wind follows the same direction. |

The natural-flora manifest already implements its 15 low-plant forms, six woody forms and 26 inflorescence shapes; no existing form is silently dropped. Shared species across communities are ecological reuse. Garden crops, ornamental shrubs, wildflowers, reeds, grasses, trees and vines have different support and growth rules; they are not all treated as one leaf material.

The inventory also includes the following separate routes. A grown-tree check does not by itself qualify them:

| Route | Existing representation and remaining review |
|---|---|
| Natural deadwood, 1812/1835 | `trees.js` scatters standing snags and fallen logs separately from living stems. These are natural deadwood, not 1871 fire damage; contact, bark and decay detail need their own review. |
| Horizon timber, 1812/1835 | A distant unlit timber ring has seasonal foliage colour but no individual branch motion or bare winter branch geometry. Its acceptance concerns skyline continuity and colour, without bringing close geometry to the horizon. |
| Short town turf and 1904 lawns | Early-town short turf explicitly omits near/mid/far tufts, and later lawn polygons also lack close blades. Previous blades popped; any replacement needs stable coverage and ground contact. |
| Glessner's baked lawn blades, 1904 | The architectural asset already has 20,000 blade triangles at Full; Balanced and Light select its blade-free reduced asset. This building-local grass is separate from district lawn polygons and needs its own wind, ground-contact, snow and tier-handover review. |
| Outdoor ornamental tubs and bedding, 1904 | Tubs/boxes are summer-only viewing reconstructions that return under glass in other seasons. Bedding supports summer and fall. These existing recipes differ from permanent sheltered K13 plantings. |
| Railway verge tufts and baked wall ivy, 1904 | Crossed-card railway grass already changes reach/density by tier and receives ground-season colour; architectural ivy has its own foliage-season material. Both have static baked/card geometry and need separate movement/season geometry review. |
| Conservatory plantings and palms, 1904 | K13 plants and palms are existing baked indoor foliage. Keep their exposure separate from outdoor weather and wind, and preserve the authored asset and placement. |
| Fire scorch on low ground, 1871 | `fire-goods.js` already adds mapped, time-driven scorch under goods and over accepted local ground. Existing scorch represents part of the aftermath despite the absence of a living low-plant layer; preserve fire arrival and reset. |

## Conditions and graphics

- The scene's own date and historical identities stay authoritative. Alternate seasons are declared viewing reconstructions, not observations of weather on an unrecorded day. Dated tree leaf-out/loss retains stable supporting wood. July-native vine fruit and shrub bloom must not survive into the wrong viewing season; intentionally seasonal ornamental recipes are separate.
- Annual crop disappearance, spring sowings, spent fall growth, winter canes, bare deciduous crowns and persistent evergreens retain their existing contracts. The 1812 scene is 14 August, before the fort was burned; it must not inherit the 1871 city's fire.
- Fire arrival remains the mapped 1871 clock, including spared areas. Burned leaves stay absent through detail/season rebuilds; rewind/reset restores the proper live state. Empty low-plant layers are not evidence of unburned crop meshes in that scene.
- Rooted bases, soil, stakes and poles stay rigid. Flexible crop stems and leaves use a bounded reconstructed stiffness and the common traveling gust. Color, sun-shadow and point-shadow displacement must agree. Conservatory plants under glass stay sheltered from exterior wind/snow: the exact K13 indoor foliage role keeps an owned exposure flag through material batching and compile clones, so the generic outdoor-season wrapper leaves it alone. Exterior wind remains absent from this baked route. Other building surfaces retain their existing treatment; this is not a general indoor-floor shelter mask.
- Full retains close geometry and fine leaf movement. Balanced uses the existing reduced representations. Light disables extra fine flutter while retaining the shared coarse gust; existing distance/visibility and template/draw ceilings still bind. The packed crop-wind attribute adds 65,369 bytes to the template set: 3,514,560 before, 3,579,929 after, under the unchanged 3,600,000-byte ceiling; far triangles remain 192,060. No new quality UI or synthetic hardware label is introduced.

## Missing garden bounded by existing evidence

`data/enclosures/wabansia_doctors_garden.json` already encloses the doctor's garden in 1835, supported for its existence by `chicago_democrat_1833_1835`, claim c017 (16 July 1834). Its 13 by 17 metre interior, house/barn clearance and gate are already reconstructed. The missing crop planting is bounded to that enclosure and its existing ground treatment: four beds and 22 placements (seven potato, five cabbage, six carrot, two currant and two gooseberry). The resulting town has 90 gardens and 381 beds; the original 89 garden objects are preserved exactly. Every crop, bed arrangement, count and position is reconstructed under `L-wabansia-garden-3866`; the later printing `mmahon_1857_american_gardeners_calendar` is a period gardening proxy, not a contemporary report about this household. No house, fence or historical species attribution is changed.

## Clipped shrubs at walking distance

The two reconstructed `globe` arborvitae at 1824 Prairie are each 1.08 metres high and 1.19 metres across. Their former closed, flat-colored crown body was drawn in the opaque wood mesh, visibly forming a green faceted ball under separate branches and leaf sprays. The same rendering route serves the clipped cone, column and standard forms. This batch replaces that body with disconnected, masked foliage sprays inside the existing clipped envelope under `L-clipped-foliage-3866`. Existing positions, nursery identities, supporting branches and outer sprays remain.

The interior now uses 64/36/20 triangles at near/mid/far instead of 128/60/40, with the existing scale-leaf atlas and leaf color/depth/distance materials. Separate quads add some vertex bytes; lower triangle counts alone do not establish a memory or performance pass. Evergreen winter foliage remains present, while leaf removal and fire act on the whole foliage batch. The 1904 garden is not subjected to the 1871 city's fire. Qualification includes a same-pose walking review of both reported shrubs through all four seasons and Full/Balanced/Light, in addition to the existing garden, vine, conservatory and mapped-fire reviews.

## Remaining realism gaps

The complete inventory is broader than this first batch. 1871 parks currently have tree stems and colored ground rather than near grass/understory; Union Park's accepted vegetation note names a deciduous/evergreen mix, but generic context stems do not establish individually sourced evergreen species. There is no garden layer in the 1871 scene. The 1904 lawn polygons lack close grass blades. Baked architectural wall ivy, railway tufts and conservatory plants use separate geometry routes and need their own bounded treatment. The actual 1904 K13 pavilion foliage previously inherited exterior winter snow because opaque `merged` materials received `patchSeason` with snow kind 1. This batch exempts only the original `k13_foliage` role on a `k13_conservatories` sidecar, separates its batch from matching outdoor materials, and preserves the loaded source material. Other interior surfaces still need a general shelter treatment; coarse indoor plant forms need their own refinement. The older separate wild tree-head route also needs its own species flowering/seed-head audit. Crop calendars remain representative seasonal recipes rather than continuous observed growth. Rain/wetness, drought, disease, snow loading and progressive individual fire damage have no general measured flora simulation.

The additional placement and growth audit identifies concrete next boundaries:

- **Water Tower shrub beds:** `data/structures/water_tower_grounds_1871.json` records Kurz's pre-fire lawn, shrub beds and young trees, but its 38 geometry blocks are fence/stonework, and the 1871 scene has no low shrub/garden route. Reread the actual original picture before placing beds, assigning species or asserting continuation to October 1871. The accepted grounds record describes burned grass/young trees; any added plants must follow mapped fire arrival and reset.
- **Orchard blossoms and fruit:** the existing settled-town record deliberately leaves July apples, cherries and peaches undrawn, and their grown architectures have no fruit/blossom stage. Improve the existing reconstructed orchard without inventing a new historical orchard or a documented yield.
- **Old merged wild heads:** the older `trees.js` tree-head path is separate from the grown shrub/vine changes and needs its own seasonal bloom/seed-head audit.
- **Garden handover:** this batch adds two metres of detail hysteresis to gardens and backyard crops. Visible handover across the boundaries still needs walking/travel review; hysteresis and shared wind alone do not establish an invisible geometry change.

Next appearance work includes less regular minor branching, better species-specific close bark and leaf forms, richer ground contact, more natural lighting and stable far representations. These are not solved by adding a citation, a new test or a higher graphics label. This audit rereads accepted project records and actual rendering routes; it does not claim a new reading of every original photograph. Placement evidence remains incomplete. New species occurrence, planting or historical condition must keep its source/grade, or be explicitly reconstructed.

## Qualification

The original complete Native gate must precede the manual commit, and the original published smoke must pass on desktop and phone before merge. Original performance, moving-frame and upload/release policies remain unchanged. Walking-height review uses actual four-season and quality states; burned/reset and evergreen behavior require their own checks. Source-labelled logs, images, matrix results and exact merge proof are retained in `kevinrhaas/chicago-evidence` under `evidence/living-flora-2026-11-29` and cited from the PR. Diagnostic screenshots do not measure physical-GPU frame time.
