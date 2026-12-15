# Lodging on the Midway approaches, July 1, 1893

The model uses hotel names, stated dimensions and illustrations from the fair season. Two years separate the fair from the insurance survey. Details taken from the latter, including the drives and service courts, are reconstructions for July 1893. See [the hotel survey](HOTEL-SURVEY.md) for the address and operating evidence.

## Raymond & Whitcomb Grand

[The company's summer tours booklet](https://archive.org/details/seriesofsummerau61raym), plate opposite page 9 and pages 12–14, supplies four storeys in pressed brick. The 300 ft elevation faces south on 59th Street. Its eastern return measures 250 ft on Washington and the western return 100 ft on Madison. The plan retains the April map's southeast corner to within 0.2 m. The eight modeled parts replace the map's approximate outline for walking and rendering. The six original control points remain in the survey for comparison.

The table gives feet east and north from the southwest corner of the veranda, then width and depth in feet. The two 45 ft open courts between the three southern ranges follow the booklet. Internal divisions, outbuildings and the stack are fitted estimates from Sanborn volume 16, sheet 9, where the building is called Hotel Del Prado.

| Part | East | North | Width | Depth |
|---|---:|---:|---:|---:|
| Front and veranda | 0 | 0 | 300 | 55 |
| Madison wing | 0 | 55 | 42 | 45 |
| Inner wing | 87 | 55 | 40 | 45 |
| Dining wing | 172 | 55 | 128 | 45 |
| Service block | 154 | 100 | 146 | 64 |
| Washington wing | 255 | 164 | 45 | 86 |
| Laundry | 154 | 203 | 101 | 41 |
| Engine house | 154 | 164 | 40 | 30 |

The plate shows six projecting upper bays, three groups of flags, a veranda wrapping the corner and the name twice on 59th Street. The lettering changes from dark to pale on the Washington return. The central entrance has two stair lanes divided by a post. From the west stairs, follow the raised walk east and then north to the Washington entrance. Two cross passages through the short wings follow the survey's first-floor drive labels. Each has a reconstructed 3.5 m clear width and a 4.13 m soffit.

The plate is promotional. The precise porch section, lights, room openings, colors, roof machinery and flags flown that day remain uncertain. The model uses the 44-star US pattern on the Grand at full detail.

## Hotel Epworth

Flinn gives 280 by 178 ft, four storeys and staff finish. [The view reproduced alongside the May 6 Tribune report](https://chicagology.com/columbiaexpo/fair103/) shows ten upper windows grouped in threes and fours in each long wing, four on the short ones and three on each corner face. The three southern fanlights and one western fanlight are recessed into round arches. The drawing shows a US flag over the main entrance and a lettered flag on the west. The latter reads as *Epworth* in the reconstruction. The original image date, lettering, other flags, rear faces and exact corner remain uncertain.

## Hotel Ingram

The March 16 Tribune description and Flinn support six storeys in brick. The 106 by 156 ft exterior puts the short side on 60th Street. The survey uses the southwest parcel shown on Sanborn volume 16, sheet 22. The northwest corner named in the 1893 descriptions falls on the Midway itself. The sheet calls the later property Hotel Ingram Flats.

Three pairs of canted bays, two recessed stair approaches on Washington and a glazed court follow that sheet. Each five-riser entrance stays inside the surveyed eastern limit. The stair heights, street finishes, sash pattern, court glazing and colors are estimates. There is no known July sign design in the materials used here.

## Walking and rendering checks

Run `node tools/test_fair_districts.mjs` after publishing the context and pictures. It exercises the hotel checks in both detail tiers. These compare the Grand dimensions and courts, follow the veranda in both directions, cross both wing drives, approach both Ingram entrances from Washington and check the meshes for obstructions at eye height. The district test also walks each flight up to the closed door and back to grade. `node tools/test_fair_dates.mjs` checks the Grand's flag stripes.
