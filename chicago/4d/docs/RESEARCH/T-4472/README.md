# First Congregational Church on Washington Street

T-4472 covers the scene of 8 October 1871. Three dormers rise above each side and one above the rear cross-gable. Three gabled porches stand on paired columns. The rose tracery, star window, wider west lancets and paired basement openings follow the print.

## Evidence

[andreas 1885 v2 west division plates](../../../data/sources/andreas_1885_v2_west_division_plates.json) · [Camera](../../../data/reference_views/first_congregational_church_1871/andreas_p762.json) · [Plate and Full model](../../../docs/RESEARCH/photo-match/first_congregational_church_1871/andreas_p762-side-by-side.jpg) · [Review](../../../data/reference_views/first_congregational_church_1871/andreas_p762.match.json)

Andreas, History of Chicago, vol. II, p. 762, an engraving published in 1885. It shows the front and west wall before the fire. The scale, stone colour, tracery detail, column spacing, depth of the rear cross-gable and unseen east wall are reconstructed. A dated view toward the rear from Ann Street would test the gable depth. A measured plan could establish the spacing of the columns.

## Matched views

Each pair shows the same camera and lighting before and after the repair. The pictures isolate the building. They use the Full master for desktop and the Light master for the phone. A camera at 1.70 m looks across the Washington and Ann Street corner. Desktop is 1280 × 800, phone 390 × 780.

| View | Desktop before | Desktop after | Phone before | Phone after |
| --- | --- | --- | --- | --- |
| Corner | [Full before](corner-full-before.png) | [Full after](corner-full-after.png) | [Light before](corner-light-before.png) | [Light after](corner-light-after.png) |

## Verification

Run from `chicago/4d` to rebuild both levels in memory, compare the bytes and check the saved review against its source, camera and model.

```sh
python3 generators/landmark_1871_emit.py --only first_congregational_church_1871 --check
node tools/image_gate.mjs --structure first_congregational_church_1871
```
