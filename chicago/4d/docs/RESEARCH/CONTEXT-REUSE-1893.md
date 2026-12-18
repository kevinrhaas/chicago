# Which parts of earlier Chicago fit July 1, 1893?

For a house or landmark, use `tools/structure_registry.py` to inspect its named phases, dates, receipts and recorded fire damage. For the surrounding blocks, run the following from the 4D directory with NumPy and Shapely 2.

```sh
python3 tools/context_reuse_1893.py
python3 tools/context_reuse_1893.py --bounds 650 -1300 2206 344 --outside-fire --rows 12
python3 tools/context_reuse_1893.py --source 1904 --pre1893-plan --medium --outside-fire --rows 20
python3 tools/test_context_reuse_1893.py
```

The tool only reports research leads. It reads the generated 1871 and 1904 contexts, the 1871 fire outlines and the block names. It does not modify a scene, grant a date to a mesh or identify a named survivor by proximity.

- Bounds are west, south, east, north in project metres. All corners of all parts must fit. Bearing turns the depth clockwise from north.
- A 1904 group keeps its wings. Group zero represents independent projections. A projected row may stand for several houses. Counts therefore refer to records or groups, never households.
- `--medium` screens for a highest principal eave of at least 5.5 m and below 16 m. This is a size filter. Storey counts, when provided, remain separate. `--pre1893-plan` selects Robinson plate 10 outlines. An 1871 lot can borrow storeys and material from an earlier survey while retaining a generated plan.
- `--outside-fire` drops any polygon that touches an inferred fire zone, including the Saturday fire. The outlines have historical and registration uncertainty. A nearby spared property is a warning to check identity. It cannot exempt a synthetic lot from the outline test.
- `--rows` limits the sample, leaving the counts complete. For 1871 the separate `block_points_in_bounds` list interpolates names along directory faces and reports the zones at those points. Only bounds filter those entries. The two photo readings have locators in place of directory pages.

## Findings at the initial inventory

| Input | Lots or groups | Outside | Inside | Edge or mixed | Medium outside |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1871 generated | 58,580 | 46,382 | 12,019 | 179 | 21,336 |
| 1871 informed by a sheet | 352 | 0 | 352 | 0 | 0 |
| 1904 projected lots | 1,296 | 1,296 | 0 | 0 | 1,036 |
| 1904 projected rows | 4,619 | 4,054 | 484 | 81 | 3,820 |
| 1904 Sanborn 1911 groups | 57 | 57 | 0 | 0 | 47 |
| 1904 Robinson 1886 groups | 19 | 19 | 0 | 0 | 7 |

All 14 block-name points fall in the south division fire zone. Within the downtown bounds above, 1,053 of 1,069 complete 1871 lots fall inside, six touch a boundary and ten clear it. Those ten sit south of Congress at the edge of the map. The 111 complete 1904 rows there are all projections. The kits remain useful as architectural vocabulary. Rebuild a specific 1893 block from dated post-fire evidence before assigning its name, address, occupant or extent.

## North side of Sixteenth

Read `robinson_1886_chicago_plate_10` on the Glessner House copy in `chicago/reference/prairie-avenue/sanborn-1911-and-robinson-1886/`. The 4.54 m fit residual and curved gutter matter here. The seven medium groups found by the third command need different treatment.

| Group after `context1904:r10:` | Reading of the plate |
| --- | --- |
| 63, 71 | Tracks fan from turntables to curved masonry engine houses. The area-based residential rule is misleading. Never import these as houses. |
| 68, 70 | Frame buildings west of Indiana at the folded edge. Check an adjoining plate before trusting the full outlines. |
| 72 | Alley-side masonry behind the east end of the Sixteenth Street row. The crossed building suggests a service use. |
| 75 | Brick frontage on lots 1–16 of Mortimer and Tappan’s subdivision, facing south. Two overlapping rectangles simplify the connected frontage. |
| 76 | Partial brick frontage west of Indiana near the gutter. The edge cuts off the row. |

For group 75, source rows 263 and 264 have centres (1348.4, −2929.7) and (1288.2, −2930.1) m. The long axes run 110.4 m and 23.2 m at bearing 90.3°, across depths of 14.2 m and 14.9 m. The overlap is roughly 6.6 m. The overlapping rectangles locate the row. The mapped party walls on Greeley–Carlson section 14 divide it into buildings. The inferred eave and the split into rectangles give no construction or demolition dates. The nearby 1891 Prairie excerpt ends at Sixteenth. The [full atlas sections 13 and 14](worlds-fairs/1893/downtown/SIXTEENTH.md) extend the reading north of the street.

The third command now prints a review of each group with the corresponding July context IDs. Groups 72, 75 and 76 map to 28 reconstructed envelopes. The other four groups stay off the housing list. The dated [registry query](../STRUCTURE-REGISTRY.md) follows named identities separately.

## Indiana, Calumet and the cross streets

Read the [1891 Greeley-Carlson plate](https://raw.githubusercontent.com/kevinrhaas/chicago-images/main/prairie-1904/files/st-greeley-carlson-1891-prairie-environs.jpg) with north to the right. Rotate counterclockwise for comparison with Sanborn 1911 Chicago volume 3. Use sheet 20 for Sixteenth to Eighteenth, 27 for Indiana and 28 for Calumet down to Twentieth, and 35 below Twentieth. Compare the order, extent, gaps, construction colour and unusual shapes. The 1891 image supplies an earlier check on individual sites. Positions come from the registered grid. A matching pair of plans supports a reconstruction between dates, with uncertainty in rooflines, façades and internal divisions. Leave later tenant labels and dated business signs out.

The cross-shaped 1623 Indiana house can also be checked on Robinson 1886. Hanford’s 2008 Calumet house has an 1883 architectural perspective. First Presbyterian at Indiana and Twenty-first has an 1887 view, the [1893 description on p. 235](https://archive.org/details/randmcnallycosbi00lawr/page/235/mode/1up) and a 1912 view. Across Twenty-first the guide already names Sinai where the 1891 atlas marks Harvard School. Local evidence can override a nearby date even within one block.

## Named survivors and replacements

Each identifier below takes the suffix `_1871` in `data/structures/`. The original 1871 records cover the fire or the end of that year. A saved structure still needs a documented later phase or an explicitly labelled reconstruction before use. This research list does not extend any canonical range.

| Record stem | What to carry forward |
| --- | --- |
| `chicago_water_tower` | The [1869 limestone tower](https://www.architecture.org/online-resources/buildings-of-chicago/chicago-water-tower) survived. [Rand McNally 1893, p. 91](https://archive.org/details/randmcnallycosbi00lawr/page/91/mode/1up) places the climbable tower on Chicago Avenue. Strong lead for the existing model. Check the summit details. |
| `chicago_pumping_station` | The 1869 works lost their roof in the fire record. [Flinn 1893, p. 497](https://archive.org/details/standardguidetoc00flin/page/497/mode/1up) lists operating works there. Resolve the repaired roof and later extensions separately. |
| `st_michaels_church` | Only the walls stood. The [parish history](https://www.st-mikes.org/our-history) dates the rededication to October 1873 and the new 290 ft spire to May 1888. |
| `st_james_episcopal_church` | The [parish](https://www.saintjamescathedral.org/community/history) records surviving stone walls, bell tower and memorial. [Rand McNally, p. 177](https://archive.org/details/randmcnallycosbi00lawr/page/177/mode/1up) describes the limestone church and 135 ft tower. Check the rebuilt parts. |
| `st_patricks_church` | [Old St Patrick’s](https://www.oldstpats.org/history.html) escaped the fire but dates spire completion to 1885. Verify their outlines independently of the earlier drawing used by the model. |
| `holy_family_church` | The [parish](https://www.holyfamilychicago.org/history) survived. The model’s own 1866 phase omits the tall tower added in 1874. See its note on Andreas volume 2 p. 401. |
| `ogden_house` | The house survived but [Rand McNally, p. 181](https://archive.org/details/randmcnallycosbi00lawr/page/181/mode/1up) locates the Newberry Library on its site. The [November 1893 report](https://chicagology.com/goldenage/goldenage139/) cannot establish July opening. |
| `oleary_cottage` | The [Chicago Historical Society and Northwestern University](https://www.greatchicagofire.org/oleary-legend/) describe a replacement house already there by the 1881 plaque. |
| `michigan_avenue_hotel`, `wabash_avenue_methodist_church` | Both survived 1871 and were lost in the 1874 fire. See the July accounts for the [hotel](https://chicagology.com/prefire/prefire028/) and the [church used as a post office](https://chicagology.com/prefire/prefire219/). The 1893 Methodist church at Fourteenth is a different site. |
| `newberry_school` | Hold for reconciliation. The fire dataset lists a survivor, while the [October 1872 Lakeside Monthly account](https://chicagology.com/rebuilding/rebuilding192/) lists Newberry among destroyed schools. Check the precise school and address before carrying over its reconstructed form. |
