# Wright’s Stable at State and Kinzie

T-4469 covers the scene of 8 October 1871. The arched sign and its two uprights meet the cornice at 14.50 m. The former 0.88 m gap is closed. The lettering is centred on the board.

## Evidence

[andreas 1885 v2 wrights livery stables plate](../../../data/sources/andreas_1885_v2_wrights_livery_stables_plate.json) · [Camera](../../../data/reference_views/wrights_stable_1871/andreas_p740.json) · [Plate and Full model](../../../docs/RESEARCH/photo-match/wrights_stable_1871/andreas_p740-side-by-side.jpg) · [Review](../../../data/reference_views/wrights_stable_1871/andreas_p740.match.json)

Andreas, History of Chicago, vol. II, p. 740, an engraving published in 1885. The 14.50 m level comes from the camera fit. The sign projection, brackets, crest decoration and finish are reconstructed. The proportions of the side windows are approximate. A dated view from State Street would test the projection of the crest and the depth of the side windows.

## Matched views

Each pair shows the same camera and lighting before and after the repair. The pictures isolate the building. They use the Full master for desktop and the Light master for the phone. These two views face the crest from Kinzie and from the State Street side. Both cameras are at 1.70 m. Desktop is 1440 × 900, phone 390 × 844.

| View | Desktop before | Desktop after | Phone before | Phone after |
| --- | --- | --- | --- | --- |
| Kinzie | [Full before](kinzie-full-before.png) | [Full after](kinzie-full-after.png) | [Light before](kinzie-light-before.png) | [Light after](kinzie-light-after.png) |
| State | [Full before](state-full-before.png) | [Full after](state-full-after.png) | [Light before](state-light-before.png) | [Light after](state-light-after.png) |

## Verification

Run from `chicago/4d` to rebuild both levels in memory, compare the bytes and check the saved review against its source, camera and model.

```sh
python3 generators/landmark_1871_emit.py --only wrights_stable_1871 --check
node tools/image_gate.mjs --structure wrights_stable_1871
```
