# California and Indiana at the foot of the steps

T-4333 revisits the [state pavilion elevations](STATE-HOUSES-TWO.md) at walking height. Both photographs come from James W. and Daniel B. Shepp’s *World’s Fair Photographed* (1893). The views document the buildings during the fair. The exposure dates and the position of individual door leaves on July 1 remain unknown.

## California

[Page 351](https://archive.org/download/sheppsworldsfair00shep_0/page/351.jpg) shows three large arches beneath the curved inscription. The contrast between the pale walls and the shaded returns is clearest at the right of each arch. A low barrier crosses part of the right opening. The crisscross grilles appear farther along the wings, beyond the bell towers.

The model carries the three arch soffits back to shaded bays. The east and west entrances share the same section. The 29 cm projection of the face, the shading behind the arches, low railings, fanlight bars on the end elevations, closed doors, lock plates, pulls and finishes are estimates. The central stair remains the public approach.

## Indiana

[Page 381](https://archive.org/download/sheppsworldsfair00shep_0/page/381.jpg) shows a flat lintel beneath a pale pointed field, nested moldings around the arch and a pair of pointed posts flanking the stair. The strongest shadow lines follow the curve all the way down to the projecting blocks above the jambs. Compare the rounded veranda openings to either side.

In the model, both tower fronts carry the projecting jambs and layered arch. The return depths, carving pattern, post dimensions, mirrored treatment, doors, hardware and colors are estimates. The photographs leave the interiors largely in shadow. Both buildings retain their closed thresholds.

## Checks

From `chicago/4d`, run the three geometry checks.

```sh
node tools/test_state_entrances_1893.mjs
node tools/test_state_houses_two_1893.mjs
node tools/test_state_pavilions_1893.mjs
```

The entrance check measures the visible profiles and picks the state buildings from the triangles hit. Vertical rays under all six California arches check the underside winding. The other checks walk eleven stair flights in this group and verify all 36 state and territorial pavilions. The drawing continues to use the district material and picking ranges. The collision footprints and treads are unchanged.

| Building | Full triangles | Light triangles |
| --- | ---: | ---: |
| California | 14,938 | 6,120 |
| Indiana | 14,184 | 7,398 |
