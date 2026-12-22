# Rear yards on State, Clark and the West Side

T-4483 · Chicago, 8 October 1871, before the fire

**Twenty skipped outlines below 40 m² in these three samples belong to five two-storey stables.** The tracer followed the lines of a symbol inside each stable. Inserting the fragments independently would turn five rectangular buildings into twenty little wedges. The 5,626 outlines below the drawing threshold cannot be treated as a count of missing sheds. A separate group of 917 outlines would overlap retained buildings.

## What the map says

I checked the full-size [D. A. Sanborn insurance map of Chicago, 1868–69](https://collections.leventhalmap.org/search/commonwealth:ht250120r) against the [traces](../../../data/traces/sanborn_1868_9/tracings.json), [outcome ledger](../../../data/traces/sanborn_1868_9/drawn_1871.json), [city](../../../data/context/1871.json) and [lots](../../../data/lots/1871.json). The [source record](../../../data/sources/sanborn_1868_9_chicago_insurance_map.json) describes an insurance survey two to three years before the scene. It gives no assurance that a particular rear building survived to 8 October 1871.

The [key](https://iiif.digitalcommonwealth.org/iiif/2/commonwealth:ht2501211/full/full/0/default.jpg) shows two diagonals across a rectangle for **stables**. Yellow indicates ordinary frame construction and pink indicates brick. The lower figure gives the number of storeys. No privy or shed symbol appears in this key.

| Sheet | Location and reading | Outline IDs |
| --- | --- | --- |
| [15](https://iiif.digitalcommonwealth.org/iiif/2/commonwealth:1j92gz864/full/full/0/default.jpg) | East of State, south of Congress, near the vinegar factory. A single frame stable carries a 2 over its X. Two abutting one-storey rectangles to the right share a drawn edge. A much smaller cell adjoins the lower one. | `s15_t0608–0611` stable, `0613–0615` adjoining units, `0624–0627` factory side |
| [14](https://iiif.digitalcommonwealth.org/iiif/2/commonwealth:1j92gz85v/full/full/0/default.jpg) | East of Clark at Adams. A narrow north–south passage separates the rows. The row beside the two-storey brick rear building includes side stairs and one-storey frame extensions. The map shows contacts and shared edges. It does not assign ownership or a common toilet. | `s14_t0025`, `0082–0083`, `0099`, `0101`, `0104`, `0106`, `0112–0113`, `0115` |
| [6](https://iiif.digitalcommonwealth.org/iiif/2/commonwealth:1j92gz775/full/full/0/default.jpg) | West Side, Centre Place between Halsted and Union. The south edge has four adjoining frame stables marked 2. Across the lane are two small one-storey frame cells beside stairs. The sheet labels Centre as a place, so this is a rear service street. | `s6_t0247–0250`, `0251–0254`, `0255–0258`, `0259–0262` stables, `0089`, `0100`, `0102`, `0108`, `0111` opposite |

There is a clear comparison elsewhere on sheet 14, outside the Clark sample. Read the full scan at x 656–1336 and y 3760–4190 beside the lumber piles. The two-storey frame rectangle explicitly says **Open Shed** (`s14_t0955`). It is already represented in the city. The narrow connector says **Run** (`s14_t0946`), and the box at the upper edge says **Steam Box** (`s14_t0804`). Both small cells fall in the 5,626 count. Their printed uses rule out treating either one as a separate backyard shed or privy.

A single-storey cell of a few square metres could have been a privy. A larger one-storey rear attachment could have been storage. Shape, colour and size alone cannot settle either identification. The privies and fuel sheds in the 1871 lot layer are reconstructed, with dimensions and placement rules in [lay_1871_lots.py](../../../tools/lay_1871_lots.py). They provide an obstruction check, never independent evidence of use.

## Where a new mass would land

The sample covers 42 cells, 40 below threshold and 2 conflicts. I grouped the four fragments of each X for inspection. That leaves 27 tests. For each stable I took a convex hull around the traced fragments, a screening estimate that omits some wall corners. All other tests use the traced edges. The check translates every polygon by its block's fitted displacement, before the generator would trim it, push it off a street or enlarge it to fit a kit. A hit on a path means the proposed insertion would need to be resolved there.

The full 281-group block fit gave these east and north shifts in metres. State stays at (0, 0). Clark moves by (+1, 0). The two sides of Centre Place move separately. The north side moves by (−3, −3) and the stable row by (−1, −5). The sheet-wide correction alone would misplace that row.

For context buildings the test uses their rotated ground rectangles. For lots it checks the placed privy, woodshed and coal shed envelopes, fences, alley strips and worn paths, including the approach to a rear gate. Overlaps are reported above 0.05 m² and fence intersections above 0.05 m. These thresholds screen out small rounding artefacts. They are not clearance standards. An empty result does not check named landmarks, all furniture, roof overhangs or vehicle manoeuvres.

**Twenty-two of 27 tests meet at least one obstruction.**

| Site | Measured conflict |
| --- | --- |
| State | Two retained buildings cover the 67.4 m² stable envelope. The two footprints occupy 29.6 and 37.8 m² of it. All seven other tests also meet existing buildings. In the separately flagged conflict `0624`, 8.8 m² overlaps `s15_t0622`. |
| Clark | The one-storey L-shaped cell `0106` overlaps 1.7 m² of a reconstructed privy and 0.5 m² of a woodshed. It crosses a fence. The brick conflict `0099` overlaps two retained buildings by 8.3 and 14.7 m². Cells `0082`, `0083`, `0104`, `0113` and `0115` clear these tests. Their shared edges, stairs and changes in storey count need resolving against the adjoining buildings. There is no evidence for five independent sheds. |
| Centre Place | The stable envelopes measure 51.0, 51.1, 52.5 and 64.7 m² west to east. They meet the drawn way by 0.7, 0.5, 0.3 and 0.1 m². Even these small overlaps require checking the fit at the street edge. The last three reach fences and the last two meet privies. Across the service street, `0111` covers 1.3 m² of worn ground and 0.7 m² of a reconstructed privy. |

### The five Clark cells without a measured obstruction

The [sheet 14 scan](https://iiif.digitalcommonwealth.org/iiif/2/commonwealth:1j92gz85v/2410,200,790,495/full/0/default.jpg) gives no use label for any of these frame cells. The two at the left, `0082` and `0083`, abut stairs and have no legible storey counts. The narrow cell `0104` has one storey. On the lower right, `0113` and `0115` share a drawn line but carry a 3 and a 1 respectively. An outline of just 6.6 m² can therefore represent part of a three-storey structure. The line gives no evidence that the two shared a roof or a household.

**Decision**

Keep the October scene unchanged. The outside walls confirm the access conflicts. A new layout would have to resolve the yards together, preserving rear access and replacing displaced reconstruction where justified. Check the view down Centre Place and across each gate on both desktop and phone, including the Light model and its per-frame cost, before approving new massing. No render change or handset performance claim is made here.

### Follow-up on the five crossed rectangles

The [outside-wall check](stable-walls.md) now traces all five stables and retests their approaches, including the plank walk from a house door. The table above preserves the initial hull comparison.

## Reproduce

From `chicago/4d`, use the project's Python with Pillow, Shapely 2, NumPy and SciPy. The default check reads the local files. The optional scan check downloads the four original images and verifies their SHA-256 values. It writes clean and annotated crops into a scratch directory. Red marks skipped small cells and blue marks conflicts. The index key and the sheet 14 shed comparison (`14-shed.jpg`) are shown unmarked. Labels on the overlays give the last four digits of the trace ID.

```sh
python3 docs/RESEARCH/sanborn-yards-1871/check.py
python3 docs/RESEARCH/sanborn-yards-1871/check.py --scans /tmp/1871-rear-yards
python3 docs/RESEARCH/sanborn-yards-1871/check.py --refit
```

The slow final command recalculates block assignments and translations using the same street mesh and land test as [the city emitter](../../../generators/city_1871_emit.py). No command writes scene assets.
