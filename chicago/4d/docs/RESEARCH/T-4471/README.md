# St. Paul’s Universalist Church on Wabash Avenue

T-4471 covers the scene of 8 October 1871. Raising the belfry cornice by 0.35 m seats the central spire and all four corner pinnacles at 29.60 m. The tip stays at 53.50 m.

## Evidence

[jevne almini 1866 universalist church plate](../../../data/sources/jevne_almini_1866_universalist_church_plate.json) · [Camera](../../../data/reference_views/st_pauls_universalist_church_1871/jevne_almini_p76.json) · [Plate and Full model](../../../docs/RESEARCH/photo-match/st_pauls_universalist_church_1871/jevne_almini_p76-side-by-side.jpg) · [Review](../../../data/reference_views/st_pauls_universalist_church_1871/jevne_almini_p76.match.json)

Jevne and Almini, Chicago Illustrated, p. 76 and the accompanying description. The model height is within 0.16 m of the stated 175 ft. The bearing height and cornice profile are reconstructed. Fine carving at the base of the spire remains simplified. A surveyed elevation would test the cornice profile and the relative heights of the pinnacles.

## Matched views

Each pair shows the same camera and lighting before and after the repair. The pictures isolate the building. They use the Full master for desktop and the Light master for the phone. An elevated camera at 29.40 m isolates the joint and the corner pinnacles. Desktop is 1280 × 800, phone 390 × 780.

| View | Desktop before | Desktop after | Phone before | Phone after |
| --- | --- | --- | --- | --- |
| Tower | [Full before](tower-full-before.png) | [Full after](tower-full-after.png) | [Light before](tower-light-before.png) | [Light after](tower-light-after.png) |

## Verification

Run from `chicago/4d` to rebuild both levels in memory, compare the bytes and check the saved review against its source, camera and model.

```sh
python3 generators/landmark_1871_emit.py --only st_pauls_universalist_church_1871 --check
node tools/image_gate.mjs --structure st_pauls_universalist_church_1871
```
