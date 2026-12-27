# Midway bazaar and gateway in 1933

The 1933 fair used the name “Oriental Village” for a group of commercial attractions along the Midway. The [Official Guide, p. 218](https://archive.org/details/officialguideboo00centu/page/n231/mode/1up) describes free admission, a bazaar, camel rides and performances in a large tent by the lake. The tent also housed The Oasis, listed on [p. 135](https://archive.org/details/officialguideboo00centu/page/n146/mode/1up).

## Evidence

[Sanborn, April 1933, image 3](https://www.loc.gov/resource/g4104cm.g017901933/?sp=3) draws the village on both sides of the street. Its label says "From Plans." Two pictures of the finished fair show it built differently, about 35 m to the south-east, all on the lake side of the street. Since T-4661 the model follows the pictures. [SOUTH-MIDWAY.md](SOUTH-MIDWAY.md) explains how they were measured.

- The [Koss panorama](https://www.loc.gov/pictures/item/2007663371/) shows the street front square on: pale walls, dark bands on the corner piers, pointed doors, tall windows and two large onion domes, centred at x 17,096 and x 17,241 of the 19,820 px scan.
- [Postcard 18](https://www.loc.gov/pictures/item/2025665694/) shows the plan from above: the courts, the gates to the lake side, the pavilion with a pyramid roof and the long show tent.
- The [Official View Book, PDF leaf 34](https://archive.org/details/officialviewbook00cent/page/n33/mode/1up) is an illustration. It gives golden domes, red roofs and slender spires.
- The [Kaufmann & Fabry photograph](https://www.loc.gov/resource/pan.6a27910/) shows the paired domes a second time.

## What the model assumes

The village's 26 parts are in `data/traces/fairgrounds/1933/midway-south.json`, each with a name, and are drawn by `oriental-village-1933.js`.

- The gold of the domes, the blue bands, the red roofs and every other colour are estimates. The view book's plate is the only guide to them.
- The north courts are partly hidden in both pictures. Their inner walls, stalls and doors are reconstructed.
- The guide gives no size for the performance tent. Its six poles and its length come from the postcard.
- The goods, textiles and flags are estimates. No sign on the village can be read.

Run `node tools/test_village_arcade_1933.mjs` to check the open gates, the stalls and the places of the two domes against the panorama.

For visual review use these cameras. Heights are metres above the ground. Angles are degrees with positive pitch upward.

| View | East | North | Yaw | Pitch | Height | Vertical field of view |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Along the street front | 2113 | -4236 | 116 | 5 | 1.7 | 65 |
| The domes from the panorama's tower | 1654.8 | -3725.9 | 138 | -5 | 68.5 | 4 |

## The route to the rides

[Walk 242](ROUTE-AUDIT.md) now passes behind the village and round the row of gabled sheds to Flying Turns. The aisles of the April plan that it used to follow lie under the photographed village. The line is a reconstruction from the open ground between the photographed buildings. Run `python3 tools/test_fair_bends_1933.py` to check wall clearance and `node tools/test_fair_routes_1933.mjs` to walk the survey line and rounded path in both directions.
