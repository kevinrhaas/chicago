# North Presbyterian Church on Cass Street

T-4470 covers the scene of 8 October 1871. The octagonal spire sits on the belfry at 31.624 m. Bringing the cornice up by 0.476 m closes the gap and keeps the tip at 59.13 m.

## Evidence

[jevne almini 1866 north presbyterian plate](../../../data/sources/jevne_almini_1866_north_presbyterian_plate.json) · [Camera](../../../data/reference_views/north_presbyterian_church_1871/jevne_almini_p88.json) · [Plate and Full model](../../../docs/RESEARCH/photo-match/north_presbyterian_church_1871/jevne_almini_p88-side-by-side.jpg) · [Review](../../../data/reference_views/north_presbyterian_church_1871/jevne_almini_p88.match.json)

Jevne and Almini, Chicago Illustrated, pp. 88–89. The text gives about 104 ft to the cornice and 194 ft to the tip. The lithograph suggests a shorter spire. The precise bearing height follows the existing proportions. The published height governs the tip. A measured section or a calibrated street photograph could test the height of the belfry.

## Matched views

Each pair shows the same camera and lighting before and after the repair. The pictures isolate the building. They use the Full master for desktop and the Light master for the phone. The Cass and Indiana Street cameras are at 1.70 m. The third camera at 31.40 m looks across the joint. Desktop is 1280 × 800, phone 390 × 780.

| View | Desktop before | Desktop after | Phone before | Phone after |
| --- | --- | --- | --- | --- |
| Cass | [Full before](cass-full-before.png) | [Full after](cass-full-after.png) | [Light before](cass-light-before.png) | [Light after](cass-light-after.png) |
| Indiana | [Full before](indiana-full-before.png) | [Full after](indiana-full-after.png) | [Light before](indiana-light-before.png) | [Light after](indiana-light-after.png) |
| Close | [Full before](close-full-before.png) | [Full after](close-full-after.png) | [Light before](close-light-before.png) | [Light after](close-light-after.png) |

## Verification

Run from `chicago/4d` to rebuild both levels in memory, compare the bytes and check the saved review against its source, camera and model.

```sh
python3 generators/landmark_1871_emit.py --only north_presbyterian_church_1871 --check
node tools/image_gate.mjs --structure north_presbyterian_church_1871
```
