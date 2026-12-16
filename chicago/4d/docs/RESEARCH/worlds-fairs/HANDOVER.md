# Chicago 4D World’s Fairs handover

December 16, 2026

Keep the next passes on the fairgrounds. Use each fair’s ten-stop Jaunt to check the view from a visitor’s position before adding more buildings. For the streets and rail yards west of the 1933 fair, see the [South Side survey and its limits](../century_progress_1933_context.md).

## Indiana Avenue, the state grounds and 57th Street

T-4374 follows [west Indiana Avenue](1893/downtown/INDIANA.md) from Sixteenth to Twenty-second. Open Carleton Flats in Go to and walk east to Indiana, then turn north on the west sidewalk. On Wabash, [Haven School](1893/downtown/FIRE-SITES.md) shows the replacement that opened in 1885. The [registry](1893/downtown/REUSE.md) separates its location from the lost 1862 school. On Washington Street, the [Venetian Building](1893/downtown/FRONTAGES.md) is one of 58 newly identified downtown fronts. The survey leaves 190 fronts unnamed.

T-4375 compares the [California, Indiana and Virginia buildings](1893/STATE-HOUSES-TWO.md) and the [Brazilian, Guatemalan and Venezuelan pavilions](1893/AMERICAS.md) with period views. T-4376 follows the two ranges of [wooden shops](1893/STONY-ISLAND-MASSING.md) around the corner at 57th Street. The 1963 HABS photograph guides the profiles. The displays and signs are reconstructed.

Serve the published site on port 8000 and run the following from the 4D source directory. The first check compares picked pixels with the building hidden and visible. The second tests every arrival in both scenes.

```sh
for size in desktop mobile
do
  SMOKE_VIEWPORT=$size node tools/test_fair_entrance_views.cjs http://localhost:8000/4d/ --published --blocks
  SMOKE_VIEWPORT=$size node tools/test_fair_arrivals.cjs http://localhost:8000/4d/ --published 1893 1893_downtown
done
```

## Six fair entrances from the public walks

For T-4368 start at the [Fisheries south portal](1893/FISHERIES-VIEWS.md), look west toward the [Ho-o-den](1893/JAPAN-VIEWS.md) and follow the south approach to [Illinois](1893/ILLINOIS-VIEWS.md). Compare the stone shafts, timber gables and raised entrance with Shepp pages 293, 243 and 375.

For T-4369 check the [Hall of Science balconies and courtyard](1933/SCIENCE-VIEWS.md), the [flower show walk](1933/HORTICULTURE-VIEWS.md) and both sides of [Chrysler Motors](1933/CHRYSLER-VIEWS.md). The 1932 prints document early construction. The Newberry card and the June 20 photograph help distinguish the built entrances from the drawings.

Serve the published site on port 8000. These checks cover six 1893 and seven 1933 positions on desktop and mobile, with a second look at the 1933 buildings at 9:30 p.m.

```sh
for size in desktop mobile
do
  SMOKE_VIEWPORT=$size node tools/test_fair_entrance_views.cjs http://localhost:8000/4d/ --published --frontages
done
SMOKE_VIEWPORT=desktop node tools/test_fair_entrance_views.cjs http://localhost:8000/4d/ --published --frontages --night 1933
```

## Verandas, exhibition halls and the pageant

For T-4364 follow the veranda around [Forestry](1893/FORESTRY-VIEWS.md), compare the three doors below the [Canada Pavilion](1893/CANADA-VIEWS.md) tower and look up at the intact [Cold Storage House](1893/COLD-STORAGE-VIEWS.md). In 1933, compare the divided panels at the [States Building](1933/STATES-VIEWS.md), the stepped tower of the [Glass Block Building](1933/GLASS-BLOCK-VIEWS.md) and the view from the audience to the lake at [Wings of a Century](1933/PAGEANT-VIEWS.md).

Serve the published site on port 8000. From the 4D source directory run the 14 camera checks at both viewport sizes and repeat the eight 1933 views in the evening.

```sh
for size in desktop mobile
do
  SMOKE_VIEWPORT=$size node tools/test_fair_entrance_views.cjs http://localhost:8000/4d/ --published --exhibits
done
SMOKE_VIEWPORT=desktop node tools/test_fair_entrance_views.cjs http://localhost:8000/4d/ --published --exhibits --night 1933
```

## Six exhibition buildings

T-4356 compares [Machinery Hall](1893/MACHINERY-VIEWS.md), [the Golden Door](1893/GOLDEN-VIEWS.md) and [the Palace of Fine Arts](1893/PALACE-VIEWS.md) with the 1893 views. In 1933 follow the west approach to [Adler](1933/ADLER-VIEWS.md), the east doors of [Travel and Transport](1933/TRAVEL-VIEWS.md) and the south front of [General Motors](1933/MOTORS-VIEWS.md).

Serve the published site on port 8000. From `chicago/4d` run the following checks. Each uses the visitor’s eye height and tests which building the visitor can select and see.

```sh
for size in desktop mobile
do
  SMOKE_VIEWPORT=$size node tools/test_fair_entrance_views.cjs http://localhost:8000/4d/ --published --landmarks
done
SMOKE_VIEWPORT=desktop node tools/test_fair_entrance_views.cjs http://localhost:8000/4d/ --published --landmarks --night 1933
```

## Six visitor districts

Use the [walks and camera checks](SIX-DISTRICTS.md) and [full reference register](FAIR-REFERENCE-REGISTER.md) for T-4350. Select **No linked view** in the comparison tool to find uncovered sites. A view may cover a different date. Verify each July 1 installation separately.

## Riding the Ferris Wheel

Start at the west ticket window on the north side. [The ride notes](1893/FERRIS-WHEEL.md#taking-the-ride) cover the simulated 50¢ ticket, six boarding positions, compressed time, reduced motion and the south exit. Check the boarding path and sightlines before adding the conductor and wire chairs.

## Fair visitors and workers

Walk from the north side of the Ferris Wheel to the German Village or visit the cafés in the north grounds. [The July outing notes](1893/FAIR-PEOPLE.md) identify the sources, estimated staff positions and clothing. Check clothing details against dated photographs before extending the sample. Retest the walking lanes after changing a path, building or shoreline.

## State buildings and planting in 1893

T-4394. Walk the west side of Michigan and the east fronts of Washington and Ohio. Check the urn and balconies outside New York, then look through the arches of the old shelter at Iowa. The [walking views and source photographs](1893/STATE-WALKS.md) document the uncertain details and the correction to Washington’s mast. A view of New York from the opposite side would help identify what stood in the right niche.

## Courtyards and shops on the 1893 Midway

T-4385. Start at the furniture shop in Old Vienna and walk east to the projecting windows in Cairo. Compare the two village entrances, the garden between the Donegal cottages and the east tower at Libbey Glass Works. The [photographs and ten walking views](1893/MIDWAY-COURTS.md) distinguish visible features from estimates. A garden plan or a view looking down into the Irish Village would help check the planting layout.

## Southern exhibits and the lagoon edge in 1893

T-4383. Start at the north face of Cold Storage, then cross the south grounds to the Dairy café and the Anthropological Building. Walk the Forestry veranda and compare its gable from above. Check the Government Building from the promenade and across the water. Finish among the willows on Wooded Island. The [photo notes and ten camera positions](1893/SOUTH-EXHIBIT-DETAILS.md) identify the estimated details. A clear view of the south Government entrance would help test its assumed symmetry with the north.

## Gardens and the north lagoon in 1893

For T-4373 walk from the south wing of the Hō-ō-den to the rose beds. Across the lagoon, compare the openings beneath the Fisheries roof, the café gallery brackets and the Illinois window groups. Finish beside a palm tub in the Court of Honor. The [photographs and camera positions](1893/LAGOON-GARDENS.md) distinguish the features visible in period views from estimates. Look for a closer view of the Fisheries drum before revising the bay count.

## Four lagoon fronts in 1893

T-4358. From Wooded Island look west to the glazing of Horticulture, then south to the shell above Mines and Mining. Farther north, compare the open sashes at the Woman’s Building and the screens across the south galleries at Fine Arts. [Photographs, sightlines and estimates](1893/LAGOON-ELEVATIONS.md) give the views to check. The district batches still use opaque glass. Verify the side and rear ornament independently before extending the photographed patterns further.

## The Court of Honor at walking height

Choose **Go to → Photos → Administration Building** and compare the gold panels and drum with plate 23. The [five elevations](1893/COURT-ELEVATIONS.md) have tests for their entrances and roof detail in both settings. Walk the north and south sides of Electricity separately. The restaurant faces the lagoon. The long department inscription faces the Court.

[The two roof comparisons](1893/COURT-SECTIONS.md) now use plates 23 and 33 for Administration and plates 1 and 21 for Manufactures. The guide’s dome diameter fits better across the faces. Engineering News gives a lower, pitched ridge over the clerestory. The next useful check is the remaining eave discrepancy in plate 21, about 40 pixels at the study resolution. Check lens and camera elevation before changing the section again.

T-4332 uses the [neutral adult base](1893/COURT-SECTIONS.md#posing-the-eight-rowers) for the faces and arms of the eight fountain rowers. Check the [three paired views](https://github.com/kevinrhaas/chicago-evidence/tree/main/evidence/1893-fair-2026-12-14/basin#reusing-the-human-model-for-the-rowers) before refining their hands. The grip positions must stay on the oars.

For a horse trial, start with the two outer horses above the Peristyle. Check ears against the skyline and hooves against the pedestal before replacing any silhouettes. A static sample of the far horse body has 1,174 triangles before mane, tail and harness. Preserve both creator credits and the CC BY 4.0 license if using its geometry. The sea horses at the fountain would need separate tails. The scene still uses the original horses.

For the Grand Basin, **Go to → Photos** now includes the Republic and both the Columbian and Lion fountains. Inspect the rear of the barge for COLUMBIA. Compare the Republic’s mantle in plate 17 and the lion troughs in Jackson’s Colonnade view. Further work needs a dated operating account for the water displays and close views of the concealed carving.

## From Congress to Prairie Avenue

Look south from **Loyal Hotel** at Michigan and South Water. From **St Luke’s Hospital**, walk [Indiana Avenue](1893/downtown/INDIANA.md) north to the pumping station. The hospital shown in 1893 follows the complex of 1885. Any survival of earlier hospital fabric remains open.

The downtown scene now connects the [Auditorium](1893/downtown/AUDITORIUM.md) to [Prairie Avenue](1893/PRAIRIE-AVENUE.md). Follow the [southern streets](1893/downtown/SOUTH-FRONTS.md) past St Mary’s and [Central Station](1893/downtown/SOUTH-STATION.md). Continue to Prairie Avenue to see four buildings with dated models, 133 additional exteriors reconstructed from the 1904 collection and six remaining simpler fronts. Inspect offers 22 period views across 29 properties. The camera settings stay in the scene for which they were measured.

Use **Cable cars** to check the [State Street shop fronts](1893/downtown/FRONTAGES.md) and the clearance between the [trains and walks](1893/downtown/TRANSIT.md). Visit [Sixteenth Street](1893/downtown/SIXTEENTH.md), then look north from **Prairie alley** along the [carriage houses](1893/downtown/PRAIRIE-YARDS.md). The train at [Congress](1893/downtown/CONGRESS-TERMINAL.md) is a stationary reconstruction.

Start a reuse pass with the [registry](../../STRUCTURE-REGISTRY.md) and [street inventory](../CONTEXT-REUSE-1893.md). Check the dated reviews before accepting an exterior. Verify the Twentieth Street setbacks and later roof details against more period views. The [stair measurements](1893/PRAIRIE-STAIRS.md) cover 128 model entrances and identify the nine that need further evidence.

## From Woodlawn to the north state grounds

Walk [Woodlawn Avenue](1893/WOODLAWN-LOTS.md) south from 62nd, then compare the [brick shop rows on Cottage Grove](1893/HYDE-LOTS.md). Choose **New York State** for the terrace and **French Pavilion** for the arches. Check the sources in [State Houses One](1893/STATE-HOUSES-ONE.md) and [Europe](1893/EUROPE.md) before extending either building.

Follow the [Woodlawn rear lanes](1893/REAR-LOTS.md) from 64th and inspect 6407 Oglesby for one of [53 directory matches](1893/WOODLAWN-ADDRESSES.md). At the [Marine Café](1893/MARINE-CAFE.md), compare the four round towers with the square towers from the crossing. Keep the Tea House and Fisheries approaches open when testing the guide dimensions.

[The Intramural line](1893/INTRAMURAL.md) follows the July railway at fair scale. Its elevational clearances are reconstructed. The 36 state and territorial buildings now have separate exterior studies. Their source notes are grouped by model in the six State Houses files under 1893. The [Ferris Wheel](1893/FERRIS-WHEEL.md) has a new whole-wheel camera and a separate pedestrian approach. Compare [the 57th Street corner](1893/STONY-ISLAND-MASSING.md) and the [Vendome](1893/VENDOME.md) before reusing those profiles in Woodlawn.

On the Midway, follow the passages into the [two Irish compounds](1893/IRISH-MIDWAY.md), the [bazaars](1893/MIDWAY-BAZAARS.md) and the [Turkish Village](1893/TURKISH-MIDWAY.md). The freestanding awning at the Japanese gate now stands by its east stalls. Its exact position is inferred. The [Dahomey exhibit](1893/MIDWAY-DAHOMEY.md) keeps a compressed yard. Compare the silhouettes of [Hagenbeck’s arena and Muybridge’s hall](1893/SHOWS-MIDWAY.md). Their entrances are separate from the earlier Ferris Wheel study. Seven new routes and two stair approaches run in both detail levels in the district checks.

Still open for research and modeling are individual railway exhibition fixtures, other Midway concessions and their booth lines, the Manitoba and the disputed Park Gate site, and the boundaries of the western exhibits. Treat the background homes as context. Keep their footprints separate from a proved address or building history.

## Inside the Midways

Use the [Midway viewing guide](MIDWAY-VIEWS.md) for T-4340. It brings together the sources for the shops, cafés, Irish gates and show fronts and the walking camera checks for both years.

## At the fair entrances

Check [the pavilion and home views](ENTRANCE-VIEWS.md) after changes to a display or door. See the [1893 endpoint register](1893/ENTRANCE-WALKS.md) before changing a wall or a step, and [the 1933 home group](1933/MODEL-HOMES.md) for the location and identification of the houses.

## Wooded Island and the 1893 grounds

T-4362. Walk to E 4480 N −11397 on Wooded Island and face west to Horticulture. Inspect the layered banks from the lagoon. [Planting evidence, camera positions and five changes at path edges](1893/WOODED-ISLAND-PLANTING.md) distinguish the observed outlines from the estimated tree forms. Check the five remaining trees in courts, terraces and edging against evidence for tree pits before moving them.

## Jackson Park water and walking routes

Compare [ten waterfront views](WATERFRONT.md) at walking height and check the [1893 route survey](1893/WATERFRONT-WALKS.md) before editing a bridge landing or the Casino terrace.

See the [1893 audit register](1893/AUDIT.md) before moving a bank or fitting another station. The bridge decks and the pier are separate from the terrain. A bare mask query will still find water under a bridge. Use the walker with the site geometry, including at both ends of every flight.

## Where to start

**Both fairs · [Comparing the pictures](PHOTO-CHECKS.md) and [walking the grounds](WALKING-DETAIL.md) (T-4228, T-4230, T-4231, T-4232, T-4233)**

Start with the [78-site review](VISUAL-REVIEW.md). The 1893 comparison has a diagnostic cutaway for the obscured photographs. Anthropology, Cairo, the Cairo minaret and the second Libbey plate disclose the distance from the surveyed camera. Six further walking positions are estimates for the northern pavilions. Additional readings cover [pavilions and the Midway](1893/FURTHER-VIEWS.md) and [three Prairie Avenue houses](1933/PRAIRIE-VIEWS.md). Check the [July 1 evidence](JULY-FIRST.md) before adding exhibits from a plan or a 1934 publication.

**1893 · [National pavilions and promenade](1893/NATIONAL-PAVILIONS.md) (T-4224, T-4225, T-4226)**

Start at **Go to → Photos → Germany Pavilion**. Look west through the trees, then walk to Spain and try both flights up to the doors. Check Haiti’s porch and the Indian Pavilion’s arches from the avenue. Follow the lakefront north to Ceylon. Across the pond, try both sides of Costa Rica, especially the lower steps on the bank. See the study for source photographs, estimated camera positions and details still needing evidence.

**1893 · [Downtown streets and Prairie Avenue](1893/downtown/REUSE.md)**

Use Jump to visit the Congress terminal. Walk State toward the river, compare [directory and atlas readings](1893/downtown/FRONTAGES.md), then try the 1800 and 2100 Prairie stops. The house cards identify estimates. The cross-year survey distinguishes construction dates from sightings and losses.

**1893 · [Island crossings](1893/island-crossings.md) and [the lake pier](1893/LANDING-PIER.md)**

Walk from Sixtieth Street to Wooded Island and Fisheries, then stop at the [Marine Café](1893/MARINE-CAFE.md). Visit the [state buildings](1893/STATE-PAVILIONS.md) and check the [Intramural route](1893/INTRAMURAL.md). At the pier, the returning sidewalk is stationary pending opening-day evidence.


**1893 · [What stood on July 1](1893/EXHIBIT-REGISTER.md) (T-4266, T-4264, T-4265)**

Compare the ice plant with the stock sheds, then walk from the lions at the Court to the [exhibition entrances](1893/HALL-INTERIORS.md). Look through the doors before following the paths through the willows on Wooded Island and on to the north inlet. The register separates parcel labels, photographs and evidence of operation for 23 outstanding exhibits.

**1893 · [Germany Pavilion by the lagoon](1893/GERMANY.md) (T-4223)**

Choose Germany Pavilion in the north group, near Spain. Look up past the three arches to the louvered tower, standing figures and open lantern. Walk up each stair and back down. Circle the pavilion for the patterned tiles, projecting windows and timbered gable. For a comparison with plate 72, look west from east 4926.34 m, north −10839.90 m. The spacing of the two bays and the hidden walls still need study. The German Village on the Midway has a separate model.

**1893 · [Walk across the Water Gate](1893/WHITE-CITY.md#water-gate-and-basin-crossing) (T-4221)**

At the east end of the Grand Basin, take the ramp from the Music Hall bank toward the Casino. Stop at the crest and face the arch. You can now see the second bridge connecting the two closed doorways above the water. In Full, look for the two inscriptions below the roundels. The lake side has six more panels.

For a repeatable walk, start at local east 5231.26 m, north −11803.79 m, facing 156.73°. Reverse at 336.73°. The new bank readings and projected bridge positions are in the [terrain record](1893/terrain/README.md). Next compare the modeled clearance and the bank elevation with a dimensioned section. Verify the individual groups on the lower piers against oblique photographs before giving them names.

**1893 · [Cairo Street on the Midway](1893/EXHIBIT-PHOTOS.md#inside-the-photograph-on-cairo-street) (T-4219)**

Stand between the obelisks and approach the ticket booth. Look at the notice, the figures behind it and the painted bands above. The photograph and guidebook disagree on prices. The booth repeats the photographed sign. Climb the three steps to the closed door and look above the number 19 for the head and headdress before returning to the lane. Continue toward the minaret and look up through the three tiers of balconies.

**1893 · [Five views of the White City](1893/WHITE-CITY.md) (T-4218)**

At the east end of the Basin, compare the Water Gate with plate 13. Look for the chariot, the dedications and the rows of figures above the columns. Three photographs and the registered plan put the arch opening near 13 m. The channel now passes underneath it on the original Court axis. Also look up at the vaults of Manufactures, the cast reliefs at Electricity, the corner of Terminal Station and the ribs of Administration’s dome. Compare the lower sculptural groups and the arched door to the photograph. The figures’ individual features still need study. From the bandstand steps, turn to see the light on the glass. At Terminal Station, look above the three arches for the raised roofline and the three lights beneath each peak.

**1893 · [The elevated station and the exterior stairs](1893/NEIGHBORHOOD.md#walking-the-steps) (T-4214)**

Find the elevated terminal by the Transportation Annex. Walk up between the two ticket booths, cross the covered concourse, then come down an outside stair. The track edge is closed. Also try the bandstands, the exhibition steps and the stoops at 64th and Oglesby. Doors to interiors remain closed.

**1893 · [Court of Honor, from the paving to the flags](1893/COURT-SURFACES.md) (T-4212)**

Start near the south bandstand, face Administration and try changing the wind in Settings. Look for the fluted urns and trailing flowers beside the musicians’ platform. Compare *Official Views* plate 26 from the stair side. The flag designs, surface colors, paving joints and individual plantings are estimates.

**1893 · [Exhibit pictures, lettering and visitor notes](1893/EXHIBIT-PHOTOS.md) (T-4209)**

Choose **Go to → Photos** for twenty standing views. Try Libbey Glass, then open **Inspect → Photos** to compare the two views. The second looks through Venice and Murano Glass from the fitted camera, so **Compare views** places the visitor 29 m closer. The Egyptian Theatre, Cairo minaret and Anthropology comparisons also give their offsets. Check the original drawing at the Stock Pavilion and the lettering at Java Village.

**1893 · [South of Machinery Hall](1893/SOUTH-ELEVATIONS.md) (T-4207)**

Start by the oval Stock Pavilion. Follow the outdoor exhibits to the Dairy and Anthropological buildings. Keep the Stock Pavilion drawing distinct from the photographic views. Check the return elevations and the lake-facing sides next.

**1893 · [Midway entrances](1893/MIDWAY-ENTRANCES.md) (T-4205)**

Walk east from Cottage Grove through the new Midway gates. Test both sides of the ticket booth at Java Village. Compare the fronts at street level with the recorded photographs. The roofs behind the German gate and the interior court layouts need more evidence.

**1893 · Twelve exhibition halls (T-4203)**

Begin with the paired towers of Machinery Hall. Look back across the basin at the arched entrance of Electricity. Continue to the Golden Door, Horticulture and Wooded Island, then take the northern walk to Fine Arts. [Photographs and camera readings](1893/ELEVATIONS.md) document the rebuilt exteriors and the remaining discrepancies. The mapped routes and footprints are unchanged. Check the side views of the lanterns and the full height of Manufactures against a second plate before adjusting its ridge.

**1893 · Administration Building (T-4110)** · [PR #2917](https://github.com/kevinrhaas/chicago/pull/2917)

[Enter Jackson Park](https://dev.chicago.polecat.live/4d/dev/1893/) facing the gilded dome. The arrival point has stayed on the west bank of the Grand Basin. The Jaunt still faces east across the water here, so turn around to see the building. The 1893 Union News plan locates the four pavilions. The official guide supplies the 250-foot height and an illustration. The model simplifies the ornament and uses schematic flags and crests. The interior remains open work. [Trace, sources and reproduction steps](1893/ADMINISTRATION-BUILDING.md)

**1893 · Beyond the Midway (T-4200)**

The [Hyde Park and Woodlawn survey](1893/NEIGHBORHOOD.md) covers 828 street buildings, [six hotels](1893/HOTEL-SURVEY.md) and 259 trees. Of the 359 mapped residential sites, 165 have numbers corroborated by the 1893 directory. The 13 existing storefront bays now have individually drawn fronts. Follow 63rd Street beneath the Illinois Central and the South Side Elevated or look behind Terminal Station for its fan of 35 tracks. The passenger cars at the Vanderbilt exhibit are stationary period stand-ins.

**1933 · Hall of Science (T-4111)** · [PR #2918](https://github.com/kevinrhaas/chicago/pull/2918)

[Enter the Century of Progress](https://dev.chicago.polecat.live/4d/dev/1933/) in the same open court used by the Hall of Science Jaunt stop. Look southwest for the carillon tower, then turn east toward the lagoon between the wings. The former lagoon-bank arrival remains a separate destination. The April Sanborn plan supplies the footprint. The guide gives the tower’s overall height of 176 feet. Sanborn also prints 125 feet near the tower. Which level this mark refers to remains uncertain. The exterior has approximate finishes and no interior passage. [Plan, elevations and sources](1933/HALL-OF-SCIENCE.md)

## Walking the 1933 fair (T-4208, T-4210, T-4211, T-4213)

[Start with the photographs](1933/README.md). In **Go to → Places**, select a site, then open **Inspect → Photos**. The 32 ground views with **From this spot** have estimated camera positions. The 121 entries cover 117 exhibit groups, three bridges and the Hall of Science.

Try the north stairs at the Hall of Science, then walk around [Time and Fortune](1933/TIME-FORTUNE.md) to see the different covers facing the lagoon. Follow the [walk notes](1933/WALK.md) for the flags, planting, paving and stepped approaches. Compare the [rail platforms](1933/RAIL-DISPLAY.md) with the Newberry views. The exact train lengths and the roof supports remain open questions.

## Comparing the 1933 exteriors

See [22 exterior studies and four desktop and phone comparisons](1933/VIEWS.md). The 1933 district register has 116 building groups. T-4199 adds two walkable bridges and revises 41 groups. T-4206 adds the three show fronts south of Carter as a group, refines the cabins and revises another 23 groups across the [Midway stalls](1933/STALLS.md), [ride entrances](1933/RIDES.md), [entrances](1933/ENTRANCES.md), [Sinclair rock garden](1933/SINCLAIR.md), [village court](1933/VILLAGE.md), [miniature village](1933/MINIATURE.md), [Dance Ship](1933/DANCE-SHIP.md), [Carter’s show](1933/MIDWAY.md) and [Lincoln Group](1933/LINCOLN.md). The April Sanborn survey sets the plans. Photographs, written dimensions and color illustrations serve different purposes. Check each side against the cited view before treating an elevation as complete. The [inventory](INVENTORY.md) links each new exterior study to its evidence. The 1933 entry remains in development.

| Area | Comparison notes |
| --- | --- |
| Roosevelt Road and the island | [Museum campus](1933/MUSEUM-CAMPUS.md) · [Foods, Dairy and Illinois](1933/ISLAND-EXHIBITS.md) · [International pavilions](1933/INTERNATIONAL.md) |
| Mainland and lagoon | [Temples and pavilions](1933/TEMPLES.md) · [Exhibit halls](1933/EXHIBIT-HALLS.md) · [Bridges and concessions](1933/LAGOON.md) |
| Midway and gardens | [Streets of Paris](1933/PARIS.md) · [Horticultural Building](1933/HORTICULTURE.md) · [Old Heidelberg](1933/LAGOON.md#dining-and-the-midway) |
| Southern grounds | [Wings of a Century](1933/PAGEANT.md) · [Model homes and industrial exhibits](1933/MODEL-HOMES.md) · [Motor exhibits](1933/SOUTH.md) |

## Six exhibition districts (T-4189)

[Building inventory and open questions](INVENTORY.md)

| Fair | Ground | Sites and groups | Parts | Open questions |
| --- | --- | ---: | ---: | ---: |
| 1893 | [Court of Honor and the lakefront](1893/HONOR.md) | 39 | 105 | 4 |
| 1893 | [North Pond, Wooded Island and the lagoons](1893/NORTH.md) | 90 | 211 | 8 |
| 1893 | [Midway Plaisance and the south grounds](1893/MIDWAY.md) | 73 | 178 | 9 |
| 1933 | [North Entrance and Northerly Island](1933/BURNHAM.md) | 19 | 61 | 4 |
| 1933 | [Lagoon, Northerly Island and Midway](1933/LAGOON.md) | 65 | 244 | 8 |
| 1933 | [Model homes and the South Entrance](1933/SOUTH.md) | 33 | 85 | 6 |

**1893.** From the west bank, look over the Grand Basin to the Peristyle. On the Midway, the path now forks around the Ferris Wheel and its 36 cars. The north district includes the state and territorial grounds, Fine Arts, the foreign exhibits and Wooded Island. The recorded plan has 35 routes and 160 dry segments, including the seven additional street alignments.

**1933.** From the Hall of Science court, walk toward the lagoon and find the Sky Ride towers. The north entrance includes Soldier Field and the museum grounds. South of the lagoon, visit the House of Tomorrow and the Travel and Transport Building. The 1933 Sanborn alignment takes Roosevelt Road to the museum approach clear of the aquarium. The enlarged network has 80 mapped routes in 341 dry segments. Two more routes remain in the archive.

The models show exteriors. The wheel and cable cars stand still. Grouped buildings share architectural details and use estimated heights where the map supplies none. These counts exclude the two arrival landmarks. They are not a count of individual historic roofs.

The [Terminal Station](1893/HONOR.md), [Moorish Palace](1893/MIDWAY.md), [Fisheries entrance](1893/NORTH.md) and [Chrysler building](1933/SOUTH.md) have individual exterior models in the district batches. Check their profiles from the recorded camera positions. Each district survey gives the reference number, coordinates, bearing and tilt under `views`. The tests visit all twenty-six positions at both detail settings.

**Repeat the checks** from the 4D directory with the following commands.

```sh
python3 tools/build_fair_context_1893.py --check
python3 tools/build_fair_context_1933.py --check
python3 tools/compile_pictures.py
node tools/test_fair_districts.mjs
node tools/test_court_walk_1893.mjs
node tools/test_north_walk_1893.mjs
node tools/test_hall_of_science_1933.mjs
```

For the next survey, refine the southern inlets and Wooded Island shoreline in 1893, then use season photographs to separate built exhibits from proposals on the 1933 insurance plans. Start with the missing and grouped sites in the inventory.

### Walkways and paving

The 1893 surveys contribute 497 lines and areas, including the two sides of the Grand Basin, the fork at the Ferris Wheel and the northern exhibition grounds. The 1933 surveys contribute 370, including the Hall of Science court, both banks of the lagoon and the model homes. The surveys overlap at intersections. These counts describe the drawing inputs.

Each district note links its survey. The context generators join the walks, subtract walls and through roads, and generally stop before the sloping bank. At North Pond and the South Canal in 1893 and along the narrow 1933 shore walks the survey specifies a tighter clearance. The paving there follows the sampled slope in two-metre sections. Narrow gravel footways meet the buildings. Continuous edging follows the resulting perimeter. Courses, widths, colours and material finishes are estimates. The [1933 North Bridge](1933/BURNHAM.md#north-bridge) carries the walk between the entrance plaza and Northerly Island. The [Science and Venetian bridges](1933/LAGOON.md#science-and-venetian-bridges) continue the island circuit. Test all three in both directions after editing the bank walks.

### Planting and street furniture

The six district notes link photographic references, site registers and camera positions. Read each plate alongside its survey. These are reconstructions of selected views. A repeated lantern or a row of benches uses the photographed type, with individual positions inferred from the plan. The scene does not reproduce every detail of a photograph.

**1893** has 1,960 placements, including 543 broadleaf trees, 486 lanterns, 214 benches, 102 booths and awnings, and two bandstands. Start at Administration to compare the lamps, tubs and balustrades. The two bandstands stand farther inland on the forecourt. The Raymond plan identifies the paired symbols at the water as electric fountains. The Ferris Wheel has arched boarding canopies, stairs and tower flags.

**T-4198** adds the [Grand Basin sculptures and fountains](1893/GRAND-BASIN.md). Walk from Administration toward the water for the rowers, then choose Night for the paired electric displays. For the next comparison, check the shoreline steps and the landing approaches against period water-level views before moving the bank.

**1933** has 1,904 placements, including 420 broadleaf trees, 27 pairs of leaning flagpoles, 93 booths and awnings, 125 flower beds and 13 shallow pool models. The 1933 registers include the Sears entrance, Administration, Federal Building, Electrical water gate, Havoline Thermometer, Maya Temple and General Motors. From the Hall of Science compare the cypress silhouettes with the official guide. At the House of Tomorrow check the exterior stair and the ribbon of windows. The Sky Ride uses the design view in the guide for its upper cables.

The seasonal Chicago tree renderer supplies the broadleaf canopies. The district layer groups repeated objects by model and colour and limits their drawing distance. The stands, pools, bandstands and stone rails share footprint checks with the map and walker. Benches, posts, plants and low ropes are scenery. Keep the scene’s street tree layer enabled when checking the views.

## Live on dev

Both fair doors and the launcher were verified on the official dev site. The four established years display **OPEN**. The two fairs display **IN DEVELOPMENT** and use the same tile size as the other years. [Launcher](https://dev.chicago.polecat.live/4d/dev/) · [1893](https://dev.chicago.polecat.live/4d/dev/1893/) · [1933](https://dev.chicago.polecat.live/4d/dev/1933/) · [Launcher PR #2737](https://github.com/kevinrhaas/chicago/pull/2737)

| Work | What landed | Merged PRs |
| --- | --- | --- |
| 1893 Columbian Exposition | Eight reproducible dated map traces, Jackson Park and Midway terrain, four basins, Wooded Island, 35 routes and 13 storefront bays near the 57th Street gate. | [#2716](https://github.com/kevinrhaas/chicago/pull/2716) · [#2728](https://github.com/kevinrhaas/chicago/pull/2728) · [#2731](https://github.com/kevinrhaas/chicago/pull/2731) |
| 1933 Century of Progress | Registered April Sanborn maps, Burnham Park and Northerly Island terrain, and 40 period-mapped routes with 235 dry street sections. The context reuses 19 date-checked Prairie Avenue alignments from 1904. | [#2729](https://github.com/kevinrhaas/chicago/pull/2729) · [#2730](https://github.com/kevinrhaas/chicago/pull/2730) · [#2742](https://github.com/kevinrhaas/chicago/pull/2742) |
| 1871 touch Light | Cold and switched Light now draw the same 2,494 near meshes in the regression scenario. | [#2720](https://github.com/kevinrhaas/chicago/pull/2720) |

The 1933 street release passed five walks in both phone and desktop profiles. A separate desktop run also passed the named streets with the newer keyboard controls. The live build matched all 20 checked runtime, terrain, and context files. The road widths and unsurveyed grades remain first-pass reconstructions. [Street release and evidence](https://github.com/kevinrhaas/chicago/pull/2742)

**1893 fairgrounds Jaunt.** *A Day at the Columbian Exposition* opens with a written welcome and a flight over the Midway. Ten stops with historical sources lead from the Ferris Wheel site to the 57th Street shops. The same grade 6.5 telling appears at the default reading setting and the 11–13 setting. The published phone and desktop checks verified the route and ending. Headless desktop rendering dropped the cold opening frames. A separate controller probe verified the flight path and landing. All four local repository partitions were covered. The resident synthesis and sparse Git fixtures passed on isolated replays. [Jaunt PR #2756](https://github.com/kevinrhaas/chicago/pull/2756) · [T-4053](https://github.com/kevinrhaas/chicago-tickets/blob/main/T-4000-4249/T-4053-1893-columbian-exposition-fairgrounds-jaunt.md)

**1933 fairgrounds Jaunt.** *A Century of Progress* opens with a written welcome and a flight to the Field Museum. Ten stops with historical sources lead across Northerly Island and south along the lakefront to Oakwood. The same grades 6–8 telling is available at the default reading setting and the 11–13 setting. The published desktop and phone runs verified all ten dry stops and the written ending. Cold headless playback on desktop skipped intermediate flyover frames. A separate controller test verified the flight path and landing. All four local repository check parts completed. The human rounds and clothing drape checks passed on isolated replays. [Jaunt PR #2770](https://github.com/kevinrhaas/chicago/pull/2770) · [T-4054](https://github.com/kevinrhaas/chicago-tickets/blob/main/T-4000-4249/T-4054-1933-century-of-progress-fairgrounds-jaunt.md) · [Current Jaunt policy](https://github.com/kevinrhaas/chicago/pull/2739)

**1933 South Side.** Look west from Soldier Field across the Illinois Central. Follow the yards south to 26th Street and the main line to Oakwood. Inspect the blocks around Prairie Avenue for the distinction between 59 earlier Sanborn rectangles and 3,721 volumes estimated from developed ground. The street grid retains 19 earlier sections. The 79 reused elm positions are part of the 1,904 placements above. [Map](../century_progress_1933_south_side.png) · [Evidence and limits](../century_progress_1933_context.md)

**1933 Prairie Avenue exteriors.** Three existing exteriors supply the surrounding fair context. Published desktop and phone checks verified all three 1933 houses and their dry approaches. The 1904 entry served both original Glessner assets. The local visual check reached the runner’s memory limit during boot. [PR #2775](https://github.com/kevinrhaas/chicago/pull/2775)

**1893 downtown.** The district adds 14 mapped streets, 64 dry sections, five river slips, the Auditorium reconstruction, and a two-way South Side Elevated connection to the fair. Published desktop and phone checks completed the round trip with dry arrivals at both ends. The district merged into `dev` on December 10. [PR #2777](https://github.com/kevinrhaas/chicago/pull/2777) · [T-4043](https://github.com/kevinrhaas/chicago-tickets/blob/main/T-4000-4249/T-4043-1893-chicago-walk-downtown-and-travel-between-co.md)

## Recovery and release

The December 7 recovery files predate both fair buildings. They hold the ordered Jaunt patches, the complete Prairie Avenue patch, the Downtown authored patch and derivation instructions, and the relevant browser and validation receipts. Use current `dev` for new work. The archived patches are for recovery only. Keep the two fairs’ map control, shorelines, grades, and place sources distinct. Reuse the earlier years’ renderer and assets where the date and setting support them. [Recovery files](https://github.com/kevinrhaas/chicago-evidence/tree/main/evidence/world-fairs-2026-12-07) · [Terrain workflow](README.md)

Use a topic branch and a PR targeting `dev` for each release. After the normal merge, verify the actual official preview and let the ticket board settle from the merged PR.
