# Five stable perimeters and their approaches

T-4483 · Follow-up to the [yard sample](README.md) · 8 October 1871

**Keep the five stables out of the scene at these positions.** The first Centre Place stable cuts across the existing plank walk to a house door. The fourth covers a cowshed and a privy. The full State stable falls inside two existing buildings. Moving just far enough to clear the municipal sidewalk leaves the conflicts in the yards.

![Measured outside walls over the reconstructed buildings and yard features on State and Centre Place](stable-walls.svg)

## Reading the wall lines

The [1868–69 key](https://iiif.digitalcommonwealth.org/iiif/2/commonwealth:ht2501211/full/full/0/default.jpg) identifies the crossed box as a stable. On [sheet 15](https://iiif.digitalcommonwealth.org/iiif/2/commonwealth:1j92gz864/full/full/0/default.jpg) and [sheet 6](https://iiif.digitalcommonwealth.org/iiif/2/commonwealth:1j92gz775/full/full/0/default.jpg), each of these five boxes is yellow and carries a 2. I traced the outside of each frame by following the ink at the perimeter, excluding the diagonals and the figure. The wall coordinates in [walls.py](walls.py) are whole pixels from the upper-left corner of the original scan. They meet on the same line wherever two units share an edge. The fourth unit on Centre Place extends about 1.6 m behind the third.

The table compares the [original hull test](README.md) with these perimeters. Areas are in square metres. The decimal places are for comparing model overlaps. They do not imply survey precision. Each number range names all four source cells inside one X. Only the line positions are measured. The X identifies a stable. Door locations, access rights and shared ownership remain unknown.

| Sheet and traces | Hull | Perimeter area | Current obstruction |
| --- | ---: | ---: | --- |
| State · `s15_t0608–0611` | 67.4 | 72.5 | The union of `context1871_core_0053_000_s_r03` and `…_r04` covers the footprint. Counting overlaps separately double counts a narrow strip. |
| Centre · `s6_t0247–0250` | 51.0 | 55.7 | 1.56 m² of public sidewalk and 7.91 m² of the plank entry walk on `context1871_core_0050_000_s_07`. |
| Centre · `s6_t0251–0254` | 51.1 | 56.0 | 1.22 m² of sidewalk and 7.64 m of fence on the `s6_t0383` lot. |
| Centre · `s6_t0255–0258` | 52.5 | 58.0 | 1.15 m² of sidewalk, a 1.69 m² privy on the `s6_t0383` lot, and fences on that lot and `s6_t0385`. |
| Centre · `s6_t0259–0262` | 64.7 | 70.4 | 1.03 m² of sidewalk, two fences, a 1.69 m² privy, a 10.8 m² cowshed and part of a woodpile on the `s6_t0385` lot. |

## Would the path stay open?

A half-metre move south clears all four public sidewalk contacts. The row still blocks the house entry walk, crosses fences on three sites and covers both privies and the cowshed. The second stable’s eastern wall runs very close to a reconstructed fence. Even a small registration change can reverse that particular result.

I translated the four Centre Place units together in 10 cm steps up to 1 m each way, giving 441 positions including the initial fit. I tested the same offsets at State separately. **No position cleared the tested routes and yard features at either site.** The second Centre Place stable in isolation clears 81 positions. Every one of those overlaps an adjacent stable held at its existing position on the sheet. The other three clear none.

The 1 m range is a local sensitivity test. It gives no grounds for a larger displacement or deletion of a fence. To revisit the row, establish the street edge with a closer control, check the adjoining building to the east, then reconcile the house door approach and reconstructed yard furniture for the entire frontage. No visible geometry changed. This review makes no claim about sight lines, wagon turns or phone cost.

## How far the evidence goes

The script projects the corners through [the existing registrations](../../../data/traces/sanborn_1868_9/registration.json), then applies the same block corrections as the original audit. State uses the Congress–Peck strip, whose four controls lie along one line. Held-out error is 5.92 m. The State cells lie 50.6–58.6 m outside the hull of control points. The corresponding figures for sheet 6 are 1.21 m error and 195.8–219.9 m beyond controls. The small sidewalk differences cannot by themselves establish where a wall stood. The reconstructed walks, fences and outbuildings illustrate conflicts with the current scene. The survey does not establish which buildings stood two to three years later.

The [lot generator](../../../tools/lay_1871_lots.py) makes a plank or flag walk from the front gate to the door. The first pass checked alleys, worn ground, fences, privies, woodsheds and coal sheds. This pass includes those tests and adds the entry walks, animal runs, livestock shelters, rear cottages, shanties and woodpiles. It keeps the same reporting thresholds of 0.05 m² for building and route overlaps and 0.05 m for intersected fence length.

From `chicago/4d`, rerun the original [scan verification](README.md#reproduce) if needed, then run the following commands. The first reports the projected wall corners and conflicts. The second emits the illustration on standard output.

```sh
python3 docs/RESEARCH/sanborn-yards-1871/walls.py
python3 docs/RESEARCH/sanborn-yards-1871/walls.py --svg > /tmp/stable-walls.svg
```
