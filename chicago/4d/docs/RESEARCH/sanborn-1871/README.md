# Sanborn conflicts in the October 8, 1871 town

T-4482 · Compare the [1868–69 atlas](../../../data/sources/sanborn_1868_9_chicago_insurance_map.json) with the [town's recorded decisions](../../../data/traces/sanborn_1868_9/drawn_1871.json). The baseline places 251 of 281 block and sheet groups. The other 30 hold 325 undrawn outlines and 76 readings applied to existing buildings. Count 58 off-block row members and 128 outlines without a block within 6 m separately. This gives 587 cases. Sheet 14 contributes no unfitted group.

Keep the current volumes and paths. Seven apparent buildings are printing or linework, detailed below. A rejected tracing supplies no evidence that the site stood empty in 1871. The atlas predates the scene and establishes neither survival to October 8 nor photographic appearance. No street, railway, walk or building changed in this comparison.

![Registered polygons and shift tests over town buildings and ways in three north-up windows](comparison.svg)

## Where the readings break down

I inspected the 2,000 px [ledger](../../../data/traces/sanborn_1868_9/ledger.json) images from the Boston Public Library via Digital Commonwealth. All seven images used for these checks matched their recorded SHA-256 digests. Distances below use the sheet fits in the ledger. A nonzero `beyond_controls_m` flags a centre over 40 m beyond the control hull. Zeroes allow shorter extrapolation.

* **[9](https://iiif.digitalcommonwealth.org/iiif/2/commonwealth:1j92gz80g/full/2000,/0/default.jpg)** · Lake to Monroe. Of 60 unfitted cases, 59 cluster along the Monroe edge west of LaSalle. All 60 exceed the control threshold, reaching 173.4 m, despite a held-out RMS error of 1.92 m. The printed blocks there mix small rear cells and larger fronts. The remaining case above the Custom House is the page number. Recheck the Monroe lots against local corners before moving a row or combining its rear cells.
* **[3](https://iiif.digitalcommonwealth.org/iiif/2/commonwealth:1j92gz74b/full/2000,/0/default.jpg)** · Both riverbanks. None of the 59 unfitted cases exceed that threshold. Held-out RMS error is 6.52 m. On the south bank the sheet shows a narrow strip between South Water and the river, with a shed and divided fronts, opposite the deeper blocks across the street. Keep those strips separate. At the bottom edge at North Dearborn the curving double lines run into the margin. Two cells close on those lines. The pale rectangles `s3_t0604` and `s3_t0605` also end at the sheet edge. Check adjoining coverage before assigning either an independent use or a complete footprint.
* **[24](https://iiif.digitalcommonwealth.org/iiif/2/commonwealth:1j92gz94t/full/2000,/0/default.jpg)** · West Side lumber slips. Of 52 unfitted cases, 37 exceed the threshold, reaching 459.6 m. The four controls give 7.39 m held-out RMS error. This sheet has roughly half the linear detail of sheets 3 and 9. The works on the west of the main panel include a mill, separate blow houses, circular features and sheds close to the rail curve. Preserve those distinctions and check the slip banks before replacing an occupied lot with a single rectangle. The separately framed insets lack a registered position.

## What would change with one more metre

All 30 groups fail at their current shifts. In 120 one-metre tests, only three clear the group thresholds. These tests hold streets, paths, tracks and block assignments fixed. They cannot establish a corrected location.

| Sheet and block | Current test | Decision |
| --- | --- | --- |
| 9 · 562 | 59 outlines shifted 13 m south. Retained coverage reaches 97.18%, but the built edge drops from 98.34% to 58.80%. | Keep the fronts. Recheck the Monroe boundary before accepting any rear cell. |
| 3 · 337, 401, 402 | The three larger groups retain 84.79%, 86.84% and 88.00% of samples on their blocks. | All miss the 90% floor. Review the quay and street offsets independently. |
| 24 · 1222 | At 16 m east and 7 m south, retained coverage is 89.44%. Another metre east raises it to 90.20%. One outline still misses the block. | Verify controls near the works. The result turns on a shift much smaller than the held-out error. |
| 5 · 380, 417 | A metre north on 380 and a metre south on 417 bring the frontage losses within bounds. Five and one outlines respectively still miss their blocks. | Check local row ends. Opposite shifts give no basis for moving the whole sheet. |

The [alternative positions](alternatives.csv) retest all 94 members of those three groups at the qualifying shifts. The corresponding offsets are in [groups.csv](groups.csv). The pair test checks every individually surviving rectangle against its peers in the same group and trial after minimum room growth. A clash records both IDs. It offers no evidence for which row should yield.

## Which individual outlines need another look

At the baseline shifts, 282 of 587 touch or overlap a neighboring tracing within 15 cm. Testing the actual polygons against the town finds 266 reaching a way, 15 reaching the rail clearance and 218 overlapping a current building. These counts overlap. All 76 retained readings overlap their recorded target building.

Clipping leaves 167 with less than half their area and another 156 under 40 m². Of the other 264, 55 use an inscribed rectangle, 26 fail the shape comparison, 134 clash with current buildings and 87 have a way, rail or grade problem. The room-sized candidates `s27_t0248` and `s27_t0321` would overlap each other. Only 34 clear this limited comparison, including 19 beyond the control threshold. Their parent groups still fail. Neither the 58 off-row nor the 128 no-block cases produce a surviving candidate.

Of the 94 retested at the alternate shifts, 25 clear the same checks, 15 beyond controls. Sheet 24 has exactly the same 21 survivors at either shift, despite the group crossing the acceptance threshold. On sheet 5, `s5_t0179` and `s5_t0180` clash with each other in the northward trial. The 25 candidates at alternate shifts all pass the same checks at baseline too. The metre-scale changes yield no new candidate. Prioritize the western works and the storage sheds beside the slips for additional controls.

## Why seven traces should be withdrawn

These are source corrections for the next full regeneration. No proposed withdrawal removes an existing building or a retained reading by ID. Group fitting must still be repeated because a change to the source membership can affect nearby buildings. In the table, boxes are nearest-pixel bounds from the upper-left corner of the ledger image, in left, top, right, bottom order.

| Sheet | Trace | Bounds | What the image shows |
| --- | --- | --- | --- |
| 9 | `s9_t0002` | 1887, 66, 1901, 78 | Inside the top-right numeral 9 above the Custom House |
| 9 | `s9_t0910` | 103, 1408, 120, 1424 | Inside the other numeral 9 in the lower-left margin |
| 3 | `s3_t0603` | 177, 1453, 526, 1485 | Frame around the adjoining-sheet reference 11 along Dearborn |
| 3 | `s3_t0608` | 1199, 1448, 1204, 1487 | Space between the paired lines at the bottom of the rail curve |
| 3 | `s3_t0611` | 1204, 1390, 1220, 1487 | Wedge between the bending and straight lines at the same margin |
| [10](https://iiif.digitalcommonwealth.org/iiif/2/commonwealth:1j92gz81r/full/2000,/0/default.jpg) | `s10_t0022` | 1965, 54, 1980, 83 | Inside the zero of the top-right 10 |
| [15](https://iiif.digitalcommonwealth.org/iiif/2/commonwealth:1j92gz864/full/2000,/0/default.jpg) | `s15_t1752` | 62, 1430, 73, 1442 | Inside the lower curve of the 5 in the lower-left 15 |

Six are classified as unfitted and one (`s9_t0910`) as having no nearby block. The broad adjacent reading `s15_t1830` includes margin and part of a pink building. Preserve its reading and split the edge manually if better evidence is found. The houses beside the number on [8](https://iiif.digitalcommonwealth.org/iiif/2/commonwealth:1j92gz79q/full/2000,/0/default.jpg) and the small labeled buildings at the edge of [29](https://iiif.digitalcommonwealth.org/iiif/2/commonwealth:1j92gz996/full/2000,/0/default.jpg) are controls against dropping buildings by edge position alone.

## Repeat the comparison

From `chicago/4d`, run the commands below. The first recomputes the five companion reports and compares them in memory. Pass `--write` to replace those reports. It runs the city's block raster and three fitting passes, which can take several minutes. The second checks the proposed tracing edits without applying them. Applying the patch to copies of all four raw sheets removed exactly seven IDs, preserved every other record and increased each sheet’s dropped count by the corresponding amount.

```sh
python3 docs/RESEARCH/sanborn-1871/audit.py
python3 docs/RESEARCH/sanborn-1871/propose.py | patch --dry-run -p1
```

* [Sheets](sheets.csv) preserves the four outcome classes from `drawn_1871.json`. [Groups](groups.csv) lists each of the 30 rejected groups, the selected translation, then one-metre perturbations in each cardinal direction inside the 25 m search radius. Each uses the emitter's push away from obstructed ways. Off-row cases belong to already fitted groups. Outlines without a block stay at their registered coordinates.
* The sensitivity test holds group membership fixed. It drops a pushed outline if less than half its samples land on the block. At most a quarter of members can be lost. At least 90% of remaining samples must fall on the block. Built frontage within 3 m of the edge may drop by at most 15 percentage points. It compares to the **final** town. The original generator tests frontage before placing Sanborn buildings. Replaying against the final buildings would also reject group 899 on sheet 18 for frontage. Keep its 143 other outlines out of this review and its seven off-row cases in their original category. A `review` result still needs independent controls and the sheet's local shift prior.
* [Outlines](outlines.csv) records each tested polygon's centroid in local metres, any retained reading target, and same-sheet neighbors within 15 cm before translation, including overlaps. A shared line alone establishes no common proprietor or roof. `overlapping` lists town buildings intersecting more than 0.01 m² of the proposed footprint, including a reading target if applicable. `way` tests a 15 cm inset against carriageways, crossings, walks, quays and decks. `rail` uses the town's 2.4 m track clearance and 5 m buffer-stop extensions.
* `retained` is the area share of the largest piece after clipping off ways. `cut` loses over half its area. `small` leaves under 40 m² and stays outside the volume test. For larger pieces the audit tries the kit's facing rectangle or an inscribed main block for irregular shapes. `rect_share` measures actual overlap with the clipped polygon before room growth. A value below 0.60 fails the shape screen. After minimum room growth by storey count, check size, ways, tracks, grade, slips and town neighbors again. `rect_clash` uses the emitter's lattice tolerance on both axes.
* Neither passing the shape screen nor clearing a clash by changing a footprint justifies adding it. The screen does not choose a kit, test every bridge approach, protected site and exclusion, or merge adjoining cells. Review any potential placement against the full generator's checks and the physical sheet first.

The script runs the original block raster and all three fitting passes. It compares the five reports against a fresh fit of the October 8 scene. The recorded outcomes retain the distinction between a building left undrawn and a reading transferred to an existing building.

To check the source evidence offline, save the seven linked ledger images in one directory as `3.jpg`, `8.jpg`, `9.jpg`, `10.jpg`, `15.jpg`, `24.jpg` and `29.jpg`. The optional check below verifies the seven SHA-256 values against the ledger before printing a proposed correction. It also checks the control images on sheets 8 and 29.

```sh
python3 docs/RESEARCH/sanborn-1871/propose.py --scans /tmp/sanborn-ledger | patch --dry-run -p1
```

## Separate command sheet for a future regeneration

[propose.py](propose.py) emits a patch on standard output. The seven source edits and all regenerated assets are intentionally separate from this baseline audit. Run in a dedicated regeneration checkout from `chicago/4d`. These commands change the atlas and city outputs. Registration runs a second time because its projected rows include town matches.

```sh
python3 docs/RESEARCH/sanborn-1871/propose.py | patch -p1
python3 tools/register_sanborn_1868_9.py
python3 tools/run_1871_emit_warm.py generators/city_1871_emit.py
python3 tools/register_sanborn_1868_9.py
python3 tools/register_sanborn_1868_9.py --check
python3 tools/run_1871_emit_warm.py generators/city_1871_emit.py --check
python3 tools/check_city_1871.py
python3 tools/check_1871_buildings_off_ways.py
python3 tools/check_1871_filler_overlaps.py
python3 tools/check_1871_sanborn_names.py
```

Diff the remaining trace decisions, reading targets, footprints and access against this baseline. Reconcile any changed groups and dependent products before updating the count assertions in the audit. Require paired desktop and phone captures at the same camera if regeneration changes a visible volume.
