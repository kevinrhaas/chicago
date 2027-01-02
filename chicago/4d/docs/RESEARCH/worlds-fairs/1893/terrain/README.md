# Jackson Park and Midway terrain readings · 1893

The working date is July 1, 1893. The extents are 2470 to 5990 m east and −12650 to −10400 m north in the 4D Chicago datum. The grid can be sampled at 2.5 m. This spans the 56th Street fair edge, the Midway from Cottage Grove to Stony Island, the fair’s southern edge near 67th Street, and adjacent Hyde Park and Woodlawn blocks shown on the Raymond sheet.

## Map registration

The Union News/Rand McNally 1:7,000 sheet is the main water source. The original JPEG is 5949 × 4338, SHA-256 `64cd826b2e1725576a88a58ed36ed3fb8d7c824f78cc568a5c7b426ea90ef227`. The Raymond & Whitcomb map is marked corrected to April 1, 1893, with approximate scale 1:8,450. Its reading frame is the University of Chicago Zoomify level 4 stitched raster, 3795 × 2616, with SHA-256 `2da19db6d044c6b75e5714161a4fdb845d084d4543b502aec4603d05308f525f` over row-major decoded RGB. Pixels use top-left origins. [Union News sheet](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg), [Raymond & Whitcomb sheet](https://www.lib.uchicago.edu/e/collections/maps/chi1890/G4104-C6-2W95-1893-R2.html).

Both maps use their own least-squares affine fit into EPSG:26916. The destination readings use the City of Chicago street-centerline dataset under the MIT license. Independently withheld streets and the Palace of Fine Arts central axis are listed in `registration-controls.json`. The Palace check uses a single midpoint of the surviving building’s north and south central porticos. The current building has undergone reconstruction. © OpenStreetMap contributors, ODbL, for the modern Palace footprint used to measure that check. [City street data at the pinned revision](https://github.com/Chicago/osd-street-center-line/blob/818b3a0d0659cc14e595fa2cd865d39f3eb63d50/data/Transportation.geojson), [modern Palace footprint](https://www.openstreetmap.org/way/24826230), [historic identification of the Palace](https://www.lib.uchicago.edu/e/scrc/findingaids/view.php?eadid=ICU.SPCL.EXPO1893).

| Sheet | Fit controls | Fit RMS | Independent checkpoints | Largest checkpoint residual | Axis scale difference |
| --- | ---: | ---: | ---: | ---: | ---: |
| Union News | 11 | 7.31 m | 6 | 7.97 m | 0.85% |
| Raymond & Whitcomb | 24 | 6.21 m | 8 | 14.09 m | 0.89% |

The two registered sheets place four independently read coastal features 10.7 to 42.6 m apart. These sample nearby bends and abutments whose cartography differs. The 2.5 m grid is a sampling choice. Coastal position remains uncertain at the scale of several grid cells and locally several tens of metres. The reconstructed far-south transition blends the two mapped shorelines over about 112 m in their shared coverage, then follows Raymond to the model edge.

## Terrain and water

The Department of Works’ Drawing 489 corroborates the dry Midway, Lake Michigan bank, North Inlet, shore at the Peristyle Water Gate, North Pond, Grand Basin, South Pond, and Wooded Island. William Henry Jackson’s fair-season photo and the official guide confirm the water entrance under the Peristyle. The drawn piers and bridge decks stay separate from terrain. Water continues under the mapped spans in the mask, with the covered bank lines and widths graded as inferred. The South Canal is a dead end by the Obelisk. The north and south northwest exhibit pond reaches appear on the Union News and official sheets. [Chicago Park District Records, Drawing 489](https://www.chipublib.org/blogs/post/happy-birthday-frederick-law-olmsted/), [Water Gate photograph](https://commons.wikimedia.org/wiki/File:Water_Gate_and_Peristyle,_from_Grand_Basin,_William_Henry_Jackson,_1893.jpg), [official guide, printed description of the Peristyle](https://upload.wikimedia.org/wikipedia/commons/1/12/Official_guide_to_the_World%27s_Columbian_exposition_%28IA_officialguidetow00flin%29.pdf#page=172).

The mask clips Lake Michigan at the stated working extent. Inside the extent, its complement is land. Wooded Island, Hunters’ Camp and the large block between the Lagoon and the lake appear as land exclusions in the connected water polygon. The preview opens on the dry west bank of the Grand Basin at 4800.00 m east and −11901.89 m north. The west fair entrance near Stony Island remains a stop. Fixed wet and dry samples in `field-notes.json` cover that entrance, the Midway, island, four named bodies, canals, Water Gate and open lake. Informal small ornamental features, piers, bridge decks, and station grade separation need their own readings before they are built.

## Water Gate checks

On the Union News sheet, (4850, 2739) falls on the horizontal paving lines south of the channel. Earlier work treated this pixel as water. Retain it in the checks as `peristyle_south_paving` and test each visible reach of the channel separately. The former mask extended nearly 20 m south of the Water Gate axis at the Basin crossing and submerged part of its approach.

The printed center (4854.7, 2700.8) and the center of the modeled opening (4857.45, 2712.55) differ by about 7.1 m, comparable to the sheet’s overall RMS error. The channel is narrower than twice that offset. For the two wet checks only, translate the center of the printed arch onto the modeled center before applying the common registration. Union News shows the channel at (4832, 2710) on the arch side of the outer bridge and at (4788, 2726) on the Basin side. These two readings keep their original pixels in `terrain-pixels.json`. The four corners of the modeled opening, the holdouts and the citywide registration stay fixed. Two additional dry checks on the paving use the unchanged sheet registration at (4798, 2701) and (4824, 2763).

The [April plan](https://www.lib.uchicago.edu/e/collections/maps/chi1890/G4104-C6-2W95-1893-R2.html) and the Union News sheet agree on a narrow passage. The latter breaks the water symbol at about 25–35 m toward the Basin. The [harbor view](https://commons.wikimedia.org/wiki/File:Columbian_Arch_and_Columbus_Quadriga-back.jpg) and [Jackson’s photograph of the Republic](https://commons.wikimedia.org/wiki/File:Statue_of_the_Republic,_William_Henry_Jackson,_1893_%28cropped%29.jpg) show the inner and outer spans. The reconstruction continues the 8 m channel under both. On the Basin side, the banks meet the earlier outline with a flared return beginning about 57 m from the gate. The width beneath each span and the transition into the inherited Basin polygon are inferred. The 2.5 m terrain grid cannot resolve a vertical quay face.

## Harbor, inlet and island banks

Re-read the Union News sheet at the harbor, South Inlet, Illinois and the two ends of the Wooded Island crossing system. The `revised_banks` entries in `terrain-pixels.json` replace inclusive runs between two original pixels. The other changes there describe the harbor edge, the inlet channel and the separate Hunters’ Camp island. The original eight traces and both map registrations stay fixed.

- **Court of Honor.** Union News shows the north end of Music Hall inside the quay at (4782, 2495) and the Casino inside the opposite bend near (4954, 2887). The April Raymond & Whitcomb sheet also gives both buildings full end walls. Its small block on a projecting quay matches the second fire and guard station marked *a* near (4797, 2991) on Union News. The inlet continues past this station, between Agriculture and the stepped headland at La Rábida. The covered banks beneath crossings and small projections around the convent are estimates. The Water Gate opening and both Peristyle landings retain the previous geometry.
- **North Pond.** Both plans give Illinois a square northeast corner beside a narrow apron. Follow Union News at (3502, 1139). The water bends around the corner and continues to the bridge.
- **Wooded Island.** Union News shows an unlettered stepped mark near (3547, 1539) on the north bridge approach. Its use is unknown. At the opposite end, both sheets show a smaller island separated by water from Wooded Island and the mainland. Union News places *ez*, the Australian Squatters’ Hut, east of the bridge at (3698, 2468). The April plan shows a small rectangle west of the bridge. Its identity is unclear, so the model leaves that area open. The mask simplifies the irregular fringe of tiny islets.

Compared with the Water Gate revision, the new mask gains 2,275 m² of water and gives up 12,458 m², a net reduction of 10,183 m². Areas below use the union of ground-contact polygons per site. The overlap column measures where the **restored** outlines would have intersected the **earlier** water mask. All nine sites now clear the mask. Distances quantify this reconstruction at the registered scale. The 7.31 m registration error and uncertainty in quay edges limit historical accuracy.

| Site | Ground area gained (m²) | Earlier overlap (m²) | Nearest water (m) |
| --- | ---: | ---: | ---: |
| Music Hall | 784.5 | 638.6 | 17.1 |
| Casino | 15.4 | 2.4 | 2.4 |
| Peristyle | 0 | 0 | 2.5 |
| Agriculture | 190.8 | 123.3 | 5.5 |
| La Rábida | 98.3 | 62.6 | 6.3 |
| Fire and guard station by Agriculture | 216.7 | 216.7 | 5.2 |
| Illinois | 140.8 | 18.9 | 3.0 |
| Unnamed building by the north bridge | 85.7 | 63.1 | 7.2 |
| Australian Squatters’ Hut | 144.6 | 144.6 | 3.1 |

Nine new dry checks cover buildings and island ground. Five wet checks cover the head, narrows and return of the inlet and both channels at Hunters’ Camp. The main lagoon, canals, Water Gate and lake form one connected water polygon. The two smaller northwest ponds remain separate.

## Banks moved to the photographs

Cameras fitted to *Official Views* plates 3, 5, 17, 21, 24 and 115 disagree with the drawn banks in five places. `photographed_banks` in `terrain-pixels.json` records each one: the surveyed line, the new line, the plates and the uncertainty. Distances are in metres along the Court's axis from the Administration Building, and across it with south positive.

| Bank | Surveyed | Photographs | Most moved | Uncertainty | Evidence |
| --- | --- | --- | ---: | ---: | --- |
| North Canal, Electricity side (now land) | 144 to 145.4 along | 158.5 along | 14.6 | 3 | plates 3, 17, 21 |
| North Canal, Manufactures side (now water) | 183 to 187 along | 197.5 at the north bridge, 200 at the Basin bridge | 16.6 | 5 | plates 3, 5, 17, 21 |
| Lagoon, south-west corner by Manufactures (now water) | 193 to 201 along | 197.5 to 203 along | 10.8 | 7 | plate 3 and the Union News sheet |
| Basin, west end north of the fountain (now water) | shore up to 18.4 m nearer the lake | 116.3 along, 25 to 46 across | 18.4 | 2 | plates 24, 115 |
| Basin, west end south of the fountain (now water) | shore up to 9.5 m nearer the lake | 116.3 along, 25 to 46.5 across | 9.5 | 2 | plate 115 and the Union News sheet |

Between the measured points each bank runs straight. That interpolation, and the line under each bridge deck, are estimates. The builder clips every change to its own recorded strip, so no other shore moves. It writes the plan's outline to `survey-water.geojson`. The planting generator still lays its rows along that outline and replants only within 6 m of a moved bank.

## Working heights

For a July lake stage, the NOAA Milwaukee gage observation is 580.09 ft IGLD85. NOAA VDatum gives 176.977 m NAVD88 at a representative Jackson Park position, about +0.193 m relative to the project’s working 580 ft reference. This is a regional lake-stage proxy. Contemporary chief engineer Adolph Gottlieb gives the open graded grounds as 6 ft above Chicago City Datum and the recent lake level as approximately 1 ft above that datum. A general open-ground height of 1.524 m above the scenario lake surface follows the 5 ft difference. Applying it to the Midway and neighborhood is a reconstruction choice. Terraces, shoreline drive, shoreline structure, canal beds and local flood levels require separate spot evidence. The Olmsted finding aid lists Jackson Park finished-grade drawing 00274-004 and the topographic sheet 00274-068. [Gottlieb, January 1892, PDF page 13](https://usmodernist.org/AMAR/AMAR-1892-0130.pdf#page=13), [NOAA Milwaukee gage table](https://www.in.gov/dA/b505bee038/10HistoricalWaterLevelTable1860-1969MilwaukeeGageIGLD1985.pdf?language_id=1), [NOAA VDatum calculation](https://vdatum.noaa.gov/vdatumweb/api/convert?s_x=-87.574&s_y=41.789&s_z=176.811432&s_v_frame=IGLD85&t_v_frame=NAVD88), [Olmsted archive index](https://olmsted.org/olmsted-trail/jobs/worlds-columbian-exposition/).

## Reproduce

The builder reads T-4029’s `source-pixels.json`, the current project datum, the supplemental terrain pixels and the named control observations. Install NumPy, PyProj and Shapely in a Python environment. When the builder is stored under `docs/RESEARCH/worlds-fairs/1893/terrain/`, run from `chicago/4d`:

```sh
python docs/RESEARCH/worlds-fairs/1893/terrain/build-terrain-inputs.py \
  --water-output data/terrain/epochs/e1893_jackson_park/water_mask.geojson --check
```

Omit `--check` to regenerate. After a bank moves, run `python3 generators/fair_terrain_emit.py --epoch e1893_jackson_park`, `tools/web_derivatives.sh` for the terrain and water, `tools/build_fair_context_1893.py`, and then the launch, gondola and rolling chair layers in `tools/lay_*_1893.*`. The water-mask and route GeoJSON coordinate arrays use project-local east and north metres. The separate `--context` read of `route-pixels.json` generates the Midway polygon plus 27 period routes. Road and rail readings are approximate centerlines; street widths, crossing elevations and footway rights of access require their own evidence. Missing connections, including the university grounds interruption on 58th Street, remain unstated.
