# Jackson Park environmental audit

July 1, 1893 is the scene date. This register uses the numbers in the owner’s audit. It covers the 1893 environment only. The downtown stop has its own scene. A mapped feature does not prove that it opened on the date shown.

## What changed on the ground

| Audit | Evidence, change and remaining limits |
| --- | --- |
| 1 | [T-4227, Court crossings](CANAL-CROSSINGS.md). Three pairs of approaches now connect over water. The deck profiles and hidden structural members are interpretations. |
| 2 | [T-4227, island walks](island-crossings.md). Nine spans tie the public walks to Wooded Island, the Japanese exhibit, Fisheries and the café. Compare each approach to its plan before editing. |
| 3 | [T-4235, banks](terrain/README.md). Music Hall recovered 784 m² of plan area. About 639 m² of its restored plan overlapped the earlier water. The Casino, Agriculture, Illinois and La Rábida also regain ground. The Peristyle was already clear. See [the Court](HONOR.md) and [northern sites](NORTH.md) for the new fire and guard station, bridge booth and Australian hut. |
| 4–5 | [T-4236, Casino Pier and boats](LANDING-PIER.md). The sidewalk is shown stationary. A July opening does not establish operation on July 1. Distinguish a moored vessel from a scheduled service. Verify any additional boat stops before modelling them. |
| 8 | [National pavilions](NATIONAL-PAVILIONS.md), including updated Germany and [the promenade](PROMENADE.md). Distinguish the national sites from Midway concessions. Ho-o-den has a new approach. Further comparisons of its galleries and gardens remain. |
| 9 | [T-4235, Marine Café](MARINE-CAFE.md). Compare plates 46, 48 and 52 from both sides of the bridge. There is an avenue between the building and lagoon. |
| 15, 21, 29 and the eight flagged paths | [T-4237, route and camera checks](APPROACHES.md). The fitted historical camera and a safe visitor standing place are separate. Java and the 60th Street booths have targeted route checks. The subway and concession circulation still need a broader review. |

The [entrance register](ENTRANCE-WALKS.md) resolves the remaining 57 endpoints from the waterfront survey and links to the photographed entrances at California, Indiana, Brazil, Guatemala and Venezuela.

The [updated walking survey](WATERFRONT-WALKS.md) covers 467 current lines, with a separate result for each direction. [Waterfront views](../WATERFRONT.md) connect the bridge and vessel studies to ten repeatable camera positions.

## Repeat the checks

From `chicago/4d`, use the recorded terrain, rebuilt context and compiled picture register. These checks exercise scene geometry, including elevated walking surfaces.

```sh
python3 docs/RESEARCH/worlds-fairs/1893/terrain/build-terrain-inputs.py --water-output data/terrain/epochs/e1893_jackson_park/water_mask.geojson --context --check
python3 generators/fair_terrain_emit.py --epoch e1893_jackson_park --check
python3 tools/build_fair_context_1893.py --check
python3 tools/compile_pictures.py
node tools/test_fair_districts.mjs
node tools/test_fair_crossings_1893.mjs
node tools/test_island_walk_1893.mjs
node tools/test_marine_cafe_1893.mjs
node tools/test_fair_approaches_1893.mjs
node tools/test_court_walk_1893.mjs
node tools/test_north_walk_1893.mjs
```

A round-trip distance includes both directions. The routes overlap and should not be added to estimate unique path length. These samples do not amount to a new census of all 411 paths.

## Remaining work by district

* **6, 20.** Trace the two Intramural loops, stations, elevated double track and four-car equipment separately from the steam elevated. Check the shared approaches at Jackson Park, the Perron, canopies, freight and railway exhibits.
* **7.** Resolve state house plans against photographs and the guide. Start with New York, Pennsylvania, Texas, Utah, Nebraska, Virginia, California, Indiana, Missouri, Florida, Connecticut, Idaho, Washington, Colorado and the Territorial Building. Review the remaining states individually.
* **10, 21, 22, 26.** Work outward from the wheel, its platforms and machinery. Check concessions, gates, signs, the Woodlawn approach, the subways and internal courtyards. Compare both Irish concessions, Hagenbeck’s, Samoa, Dahomey, Turkey, Germany, Vienna, Cairo, Japan, China, Libbey, Java, Persia, India and the Moorish Palace against the images before extending generic frontage.
* **11–13.** Use the downtown stop for the Congress terminal, street walls, Masonic Temple, Palmer House, Central Music Hall, State, Michigan, Wabash, Dearborn, Lake Park, cable cars, bridges, wharves and lakefront railway. Exclude the later Loop.
* **14, 24, 27, 28.** Check the nine bays and four returns at 57th Street, lodging on 59th, Woodlawn lots, west boundary, university and show grounds. Verify each reused parcel against a dated source.
* **16, 17, 25.** Compare the Court sculptures and entrances, then each principal hall, monument, loggia and interior visible from the public walks. Photograph both light levels and retain discrepancies between views.
* **18, 19, 23.** Follow the garden paths, inlet, beach, livestock enclosures and service yards. Check plant contact, July foliage, vessel dates, gates and ground wear.
* **54–58.** Compare silhouette, window bays, materials, surroundings, transitions and shadows at matched camera positions. Repeat cold and warm loading in Full and Light. Distinguish a late load from a permanent hole. Preserve the intact Cold Storage Building.

Additional subjects for dated evidence include Vanderbilt and Ore Mining, the ethnographical grounds, Siam, Hunters’ Camp, the north village, floating exhibits, Public Comfort at 56th, Rolling Chair Company, French Bakery, nursery, captive balloon, Ice and Sliding railways, model Eiffel Tower, the wheel machinery, Midway entrances, southern auxiliaries and boundary structures. A track, plan label or concession parcel alone does not settle the built elevation.
