# T-4485 · Withheld crossings on October 8, 1871

**Retain the four omissions.** Two pivots are documented before the fire but their road opening dates remain unverified. Three of the southwest crossings carried traffic in March. Their unresolved question is where the approaches met the water. Western requires two separate checks. North Halsted has one identified span and an unconfirmed second crossing.

## Evidence by crossing

The [Board of Public Works](../../../data/sources/chicago_public_works_1871.json) counted pedestrians and vehicles on **March 31 from 6 a.m. to 7 p.m.** The count covers one day. Read [p. 48](../../../../pre_fire_v1/media/research/works-1871-p48.jpg) with the [p. 49 table](../../../../pre_fire_v1/media/research/works-1871-p49.jpg) and the superintendent’s April 1 report on [pp. 112](../../../../pre_fire_v1/media/research/works-1871-p112.jpg) and [113](../../../../pre_fire_v1/media/research/works-1871-p113.jpg). Dimensions below are reported bridge lengths. The road and river positions in the model are reconstructions from [Mitchell’s 1870 map](../../../data/sources/mitchell_1870_chicago_map.json) and other street evidence.

| Omission | Contemporary evidence | What still needs verification |
| --- | --- | --- |
| 1 · Erie | North Branch, 200 ft, built 1871, “Not in use.” The April report names the new bridge. Mitchell shows offset approaches near Erie and Third. | A dated road acceptance or traffic notice and the west approach over the tracks. The [May 19, 1908 Tribune account](https://chicagology.com/harbor/riverbridges/eriestreetbridge/) dates the failed bridge to after the fire. That retrospective account conflicts with the spring construction record and cannot date the opening. |
| 2 · Twenty-second | South Branch, 210 ft, built 1871, “Not in use.” The Board describes vessel jams, detention claims and widening already under way at this pivot ([p. 19, Chicago Harbor](https://archive.org/details/annualreportboa06workgoog)). | This is strong evidence of a physical obstruction. A dated notice of approaches accepted or traffic crossing by October 8 would establish road use. |
| 3a · Main | South Branch, 152 ft, 1868. The March table records 1,228 pedestrians and 418 vehicles. The drawn Main Street runs diagonally toward the lumber district. | A plan tying that street across the intervening blocks to the north bank. The south-side street reading is limited to the line south of local northing −4500 m. Extending it on a straight bearing would invent the landing. |
| 3b · Fuller | South Branch by ditto marks, 125 ft, 1865. The March table records 696 pedestrians and 125 vehicles. Fuller approaches the forks through a rotated grid. | Identify the channel and far landing from a large-scale plat. The South Fork in the check below is a search area. |
| 3c · Archer | South Branch, 152 ft, 1870. The March table records 2,555 pedestrians and 716 vehicles. The [April 26, 1871 Tribune clipping](https://chicagology.com/wp-content/themes/revolution-20/chicagoimages5/chicagotribuneheadline26april1871archerbridge.jpg) lists construction over Healy Slough at Archer and dredging. The [map excerpt attributed to Sanborn, 1869](https://chicagology.com/harbor/riverbridges/archeravenuebridges/) shows a narrow side channel crossing Archer near Grove east of the South Halsted bridge. | Resolve whether the slough project and the counted span are separate. Check a surveyed slough trace and the South Fork crossing independently. An expenditure line cannot establish a replacement opening. |
| 3d · Western | The table gives West Fork of South Branch, 125 ft, 1869, **“No account.”** The superintendent also reports a new bridge at Western over the Illinois and Michigan Canal. | Distinguish two possible spans. Mitchell separates the fork and canal. The canal at Western lies on a reconstructed extension. Seek both a West Fork bridge plan and a canal engineer’s station record. |
| 4 · Halsted at east Goose Island | The 140 ft North Halsted bridge of 1866 is listed on the North Branch. Mitchell distinguishes that branch from the eastern canal. The canal near raster pixel (1003, 934) lacks an unambiguous continuous Halsted deck. | Seek a second canal-specific span or tender record. Keep the western North Halsted span and the separate Division Street canal crossing at their own locations. |

**Later checks.** The [1873 Board report, p. 105](https://archive.org/details/annualreportboa08workgoog) lists expenses for Erie, Twenty-second, Throop, Fuller, Archer, Western, North Halsted and both Division crossings. Throop is a lead for Main. A later list alone cannot establish the identity or date of an earlier crossing. [Andreas, volume II, 1885](../../../data/sources/andreas_1885_v2.json), in the bridge inventory immediately before “Clark Street Bridge,” repeats Erie’s “not then in use” and gives the Twenty-second dimensions. Neither supplies an October opening date. No dated opening notice for either road was located in the material checked.

## Public approaches in the generated city

Run from `chicago/4d` with NumPy and Shapely 2 installed.

```sh
python3 docs/RESEARCH/crossings-1871/approaches.py
```

[The checker](approaches.py) compares the four omission records in [the plan](../../../data/context/1871/plan.json) and [the emitted city](../../../data/context/1871.json), then tests nine local windows in the October 8 build. Window coordinates are search bounds in reconstructed east and north metres. They do not propose historical bridge centres. The Fuller window stops south of the known Reuben deck. The Archer bend window tests the current land where a side channel needs investigation.

Each road, walk and crossing strip is a full-width rectangle between its emitted endpoints, clipped to the window. Clearances measure the shortest horizontal distance to **any potentially wet terrain cell**, including slips. A 10 m cell is included in full if any corner is at or below water plus the [terrain metadata](../../../data/terrain/epochs/e1871_prefire/heightfield.json) mesh and quantisation tolerances (0.0275 m combined). Bilinear heights inside each remaining cell exceed this threshold. This deliberately understates the distance to the waterline. The script fails on contact, a missing named road, or a bridge deck entering a window.

| Search area | Public strips | Minimum across all strips (m) | Minimum for named roadway (m) |
| --- | ---: | ---: | ---: |
| Erie | 232 | 17.17 | 19.15 |
| Twenty-second | 75 | 4.05 | 9.43 |
| Main | 104 | 36.46 | 253.68 |
| Fuller | 146 | 8.80 | 154.04 |
| Archer near the bend | 145 | 36.46 | 40.66 |
| Archer at South Fork | 69 | 3.76 | 5.78 |
| Western at West Fork | 36 | 8.30 | 11.02 |
| Western at canal extension | 33 | 6.70 | 74.38 |
| Halsted at east canal | 53 | 4.59 | 8.39 |

All nine windows cleared the test with zero intersecting bridge decks. The narrowest margin was 3.76 m at Archer on the South Fork. The much larger Main and Fuller roadway gaps show how much connecting approach would need evidence. A dry approach in the present terrain cannot validate a missing historical channel. This check covers static public strips and bridge decks only. It does not exercise visitor movement, traffic routing or the appearance of road ends at eye level. No scene geometry changed.

## Where the roads stop

In five windows the October geometry supplies opposing road ends. The checker measures the entire transverse edge of each ribbon, including the two outer corners. The first clearance in each row belongs to the eastern or northern bank, except at Halsted where the first is south. The last column measures the straight line between the two road centrelines at their ends. In every case that line crosses the conservative wet-cell set while both edges stay dry. These gaps include the setbacks on land and cannot supply historic span lengths.

| Road | First edge clearance (m) | Opposite edge clearance (m) | Centre to centre (m) |
| --- | ---: | ---: | ---: |
| Erie | 19.15 | 137.47 | 260.11 |
| Twenty-second | 9.43 | 12.87 | 112.87 |
| Archer at South Fork | 13.40 | 5.78 | 96.39 |
| Western at West Fork | 11.02 | 12.13 | 83.38 |
| Halsted at east canal | 11.89 | 8.39 | 146.21 |

Main, Fuller and the canal extension at Western have only one approach in their windows. Archer continues over dry ground at the bend. The nine-window test includes those strips without pairing them with conjectural opposite banks.
