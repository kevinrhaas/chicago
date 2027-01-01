# Web-to-Unreal parity tracker

Owner priority, 2026-09-20: improve the standalone app to the current web renderer's
quality, then streaming. This is a **work inventory**, not a completion receipt.
For every comparison, pin the same source SHA, scene date, terrain epoch and quality
preset. Update this matrix with exact layer/route coverage and links to receipts;
mark partial work partial. Refresh the inventory against current web code before
closing a slice, because the web app continues to change.

The web app's navigation and interaction flows are listed row by row, with native status
and owner, in [WEB-INTERACTION-INVENTORY.md](WEB-INTERACTION-INVENTORY.md) (T-1475 step 1, `dev` at
`0ba4175cb2b8`, 2026-12-27).

| Capability | Current native evidence / gap | Owner and next acceptance |
|---|---|---|
| Fresh Mac build and downloadable preview | T-1464 packaged terrain/structures; first GitHub prerelease published. One command builds, tests and zips the newest validated dev commit and publishes nothing (`web_slice/build_latest_app.py`, #3389); full run on `069294d936ca` | T-1472: the owner decides what is published; the upload must send the tested ZIP |
| Scheduled source assets and incremental imports | A whole year is exported as 200 m tiles with hashes; a later import touches only what changed ([TILES.md](TILES.md), T-3910, T-1358). The importer's contract test passes 20 of 20 in a real project. 1812, 1835, 1871 and 1904 are counted against the year's own records, with a reason for each record that is not in the tiles | T-3910: harbour vessels, fire ruins, wires, horse teams and worn paths are named as not carried |
| Structure placement and terrain contact | 1835: the full ground mesh is kept, 756 land structures are checked by engine trace, and 8 faults shared with the web are listed. A packaged walk of 301 m from the Sauganash over the South Branch bridge to the Green Tree passes (T-1473, #3380, #3386) | The 8 listed faults need changes to the buildings' own data (three doors: T-3605) |
| Roads, alleys, frontage/plank walks, bridge and wharf approaches | Market Street, Sauganash to the South Branch bridge, 1835: a packaged walk of 196 m passes and four views are compared with the web. The plank crossing at Lake Street flickers; street colour differs; nothing beyond the slice | T-1360: fix the flicker, then Lake Street east from Market as the next bounded slice |
| Trees, shrubs, grasses/reeds and other current flora | 1904 block and the Market Street corridor carry the web's trees as exported meshes. Tall grass is missing on the corridor, reeds are solid slabs, and shade under crowns is darker than the web's | T-1474: shared deterministic instances, grounded placement, materials/LOD/performance on a corridor, then remaining coverage |
| First-person input, map, search and place inspection | Native map (north-up, turning arrow, two views), name search, card with grades, citations and review status, separate jump, pause screen; packaged and checked in 1904 and 1835 (#3383). Not native: people, businesses, photos, routes, filters, confidence view, year and time ([inventory](WEB-INTERACTION-INVENTORY.md)) | T-4666: compass, inset map, routes and pace, year and time, confidence view |
| Confidence, citations and review constraints | Source sidecars retained, native confidence display absent | T-1475 supplies initial cards; T-1356 keeps complete confidence visualization and review-aware interaction pending |
| Year/epoch switching and historical continuity | Native preview is fixed to 1835 | T-1356: bounded successor after navigation/data contract; date-specific assets, terrain, spawn and preserved review constraints |
| Fences/enclosures, yards/wells, boats/wagons/camps/signs and other props | Some committed structure GLBs present; procedural web props/enclosures absent | T-1356 inventory; bounded successors after shared exports, one layer/route at a time |
| Fauna and other non-human scene life | Web fauna module exists; native coverage not established | T-1356: inventory source-supported animals and behavior, export/instance/performance slice under existing historical constraints |
| Research and community data views | Native research UI absent; web includes businesses, residents, census, population, evidence and liberties modules | T-1475 inventories entry points ([done](WEB-INTERACTION-INVENTORY.md), §12); T-1356 retains bounded data-card/view successors with runtime-safe provenance, including Native/Métis and Black resident records under existing review rules; the people out of doors are [in the engine for 1835](TILES.md#the-people-in-the-engine) |
| Water, ground/building materials, atmosphere and lighting | 1904 Glessner block: 160 full-detail masters with Nanite; Lumen, virtual shadows and exposure from the scene's hour; Unreal street, walk, curb, lawn and stone surfaces; compared with the web at four places (#3385). Gaps: window blinds, granite tint | T-3907: the owner's judgement of the four pairs; other blocks and years after it |
| Settings, accessibility and other current web interactions | Small native controls overlay only | T-1475 inventories current controls ([done](WEB-INTERACTION-INVENTORY.md), §9 to §11); T-1356 keeps remaining input/UI flows and supported presets pending |
| Full-town collision, scale and performance | 1904 block, packaged: Glessner front door to stable on foot, 174 m, 9.6 ms mean and 16.0 ms at the 95th percentile at 1600x900 on an M5 Max; lawn crossing at a fixed 120 frames a second. 1904 as a whole year, editor binary at 1920x1080: 15.4 ms median and 22.7 ms at the 95th percentile while walking, 14.1 GB. 1871 likewise: 12.3 ms and 20.3 ms, 15.0 GB. Fences in the 1904 block have no collision | T-3910: a packaged whole year, the slow single frames, and a distant city past 1.2 km |
| Windows and broader Mac distribution | Apple Silicon development build only, locally signed | T-1356 tracks Windows qualified-runner packaging and Mac signing/notarization/second-machine qualification as separate future slices |
| Streaming and server handoff | Local browser stream: black bars and static fixed by a GPU fence (T-1359, #3384). 10 minutes at 1080p60, 37,084 frames, none spoiled, no packets lost. Chrome on the same Mac only; other browsers, an outside network and the mouse in a streamed page need work | T-1361: approved host, deployment and rollback |

A slice's closing receipt includes source/bundle hashes, layer/feature ids, known
omissions, before/after or matched-view images, normal route/input checks, target
hardware/preset, performance where affected, and reproducible build instructions.
Human figures may be drawn: the owner lifted the earlier rule on 16 October 2026 (*"I think human
figures are ok once we are able to render them and go through those tickets"*), for everyone alike and through the
portable-human files alone (`AGENTS.md`, "Standing constraint — 1835 and Indigenous history"). Preserve all
historical confidence, source rights and Indigenous-review constraints. No generic remote web worker can close a row
requiring Unreal execution merely by generating data or passing schema tests.

The four owner-requested new tickets are explicitly queued now. Additional layer
expansion stays under T-1356 and is split into one bounded successor when its
predecessor establishes the contract. Do not drop the remaining matrix rows or close
overall parity after the first road, flora corridor or search screen.

Inventory starting points in `renderers/web/js/` (for navigation, search and cards use
[WEB-INTERACTION-INVENTORY.md](WEB-INTERACTION-INVENTORY.md) instead: the visible Go to
is now `welcome.js` and a building's card is `apps/inspect-view.js`): `navigation.js`, `goto.js`, `travel.js`, `route.js`, `hud.js`, `popup.js`, `confidence.js`, `citations.js`, `businesses.js`, `residents.js`, `census.js`, `population.js`, `evidence.js`, `liberties.js`, `flora.js`, `trees.js`, `plants.js`, `fauna.js`, `streets.js`, `frontage.js`, `wharves.js`, `enclosures.js`, `yards.js`, `wells.js`, `boats.js`, `signage.js`, `terrain.js`, and `world.js`. A module name is an inventory lead, not evidence that its whole behavior is enabled in the selected web scene.
