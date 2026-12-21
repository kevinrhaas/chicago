# Rush Street to Lake Michigan · 8 October 1871

T-4479 · 10 a.m. on the pre-fire river

The 22 m tug `v1871_main_stem_015` leaves her berth at east 928.01, north 162.81. The pilot steers south of the pivot, crosses the bridge axis at 1064.36, 197.16 after 41.1 seconds and reaches the mouth near 2091, 160 after 301.6 seconds. At the crossing the span is open 90°. It closes behind the tug. The largest departure of the tug's waterline from the water plane is 0.080 m during the bobbing cycle.

This is a test run with the model's actual helm, October terrain, bridges, moored vessels and moving fleet. Steering targets are reconstructed. The test advances in tenths of a second and checks the pilot's own hull clearance again after traffic moves. It detects no overlap with the tug on this passage. A direct approach closer to the pivot hit the protection pier in an earlier trial. Horse cars, trains, fire and other starting times are outside this test.

## What the pictures constrain

- In [Whitefield's view from Norton's Block](https://tile.loc.gov/storage-services/service/pnp/pga/08300/08309v.jpg), a low, pointed protection pier occupies the middle of the channel. At the lower right landing there are vertical piles, a timber cap and a stack of casks. This [lithograph dates to 1861](../../../data/sources/loc_pga_08309_whitefield_rush_street_bridge_1861.json). It can suggest a working arrangement ten years later. It cannot establish the later truss design, crib pattern or berth inventory.
- [Copelin & Melander no. 71](https://tile.loc.gov/storage-services/service/pnp/stereo/1s10000/1s12000/1s12600/1s12616v.jpg) shows the open bowstring span along the long protection pier. Compare the narrow strip of open water beside the schooner at left and daylight between the piles at right. This is the South Branch, looking north from Randolph, an analogy for the mechanism and timberwork. The [pre-fire date is probable](../../../data/sources/loc_stereo_1s12616_copelin_melander_river_north_from_randolph.json).
- The [Rush Street photograph reading](BRIDGE-HOUSES.md) records Carbutt's small gabled tender's house, sash and board siding. The museum refused a fresh image request during this pass. The existing house remains part of the static bridge asset while the span turns. Detail selection removes the fine trim at distance. The house checks cover the baked walls, roof, pane and both trim tiers.

## Two repairs

A shallow bank could stop a gangway under the quay. At the tug the previous landing stood 0.108 m above the river after a 2.1 m run. The corrected landing reaches the 3.32 m deck after 5.85 m. A short quay section ends before this tug's usual station, so her gangway starts 2 m farther forward. Search both ways along the same rail up to a quarter of a hull length, testing the actual deck polygons. Allow 9 m to reach the decking and 0.6 m onto it. These limits and the gangway stations are reconstruction choices. All 18 mapped berths on the route now land on planks. The fix concerns the support surface and crew positions. It adds no new ship mesh.

Near the mouth on the north bank, the rack at 1577.86, 206.32 had four casks spaced 0.785 m apart, leaving the three above unsupported. Their new 0.64 m pitch lets the upper bilges touch both neighbours. The bottom course rests on the deck at each detail level that draws a rack. The wooden heads now meet the staves along a common rim. A narrower disc set 25 mm into each end let daylight through the barrels. Cases, bales and sacks now have all four walls and rest on the preceding course.

| Controlled comparison | Before | After |
|---|---|---|
| Rack · desktop | ![Casks before, desktop](passage/rack-desktop-before.jpg) | ![Casks after, desktop](passage/rack-desktop-after.jpg) |
| Rack · phone | ![Casks before, phone](passage/rack-phone-before.jpg) | ![Casks after, phone](passage/rack-phone-after.jpg) |
| Crates · desktop | ![Crates before, desktop](passage/cases-desktop-before.jpg) | ![Crates after, desktop](passage/cases-desktop-after.jpg) |
| Crates · phone | ![Crates before, phone](passage/cases-phone-before.jpg) | ![Crates after, phone](passage/cases-phone-after.jpg) |

These WebGL views isolate the renderer's freight meshes and materials under fixed daylight on a level test deck. They omit the surrounding waterfront, crew and traffic. The field of view is 36° vertically on desktop (1280 × 800) and 85° on phone (390 × 780). Each pair keeps the same camera.

- Rack, seed 324134, Full on both screens. Light draws upright drums here. Stand 4 m east and 0.16 m south of the pile centre, 0.68 m above the deck. Aim at the centre 0.54 m above the deck.
- Crates, seed 800793, Full on desktop and Light on phone. Stand 5.2 m west and 1.35 m south of the pile centre, 1.63 m above the deck. Aim at the centre 0.75 m above the deck. The missing side faced the observer from this angle.

## Repeat the checks

From `chicago/4d`, run `node tools/test_rush_passage_1871.mjs` for all mapped gangway endpoints, the route, freight centres, cask contacts, cases, piles and tug movement. The rack uses freight seed 324134. Then run the following checks.

- `node --test tools/test_photo_quays_1871.mjs tools/test_photo_bridge_houses_1871.mjs` checks open piles against solid crib faces, bracing, caps, posts and the 22 landing houses.
- `python3 tools/test_photo_works_1871.py` checks the upper loading sills, pier clearances, hoists and far rooflines of the brick templates. The [photograph and print comparison](WORKS.md) explains their limits.
- `python3 tools/test_photo_wharves_1871.py` checks 569 working quays and 401 loading fronts. Individual timber species, exact door and hoist dimensions and the freight at any particular October berth remain uncertain.
