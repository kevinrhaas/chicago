# Shedd Aquarium from the south, 1933

[Closer view from North Bridge](details/shedd-zoom.jpg) · [West portico in afternoon light](details/shedd-west.jpg) · [South approach on a phone](views/shedd-phone.jpg)

[Look north at the south wall](details/shedd-south.jpg) · [View from the bridge](details/shedd-bridge.jpg) · [Museum approaches and stairs](MUSEUM-CAMPUS.md)

The dark pyramid above the marble walls was a skylight. Its steel frame carried translucent glass, with a tall trident at the summit. In the [September 29, 1933 aerial](https://commons.wikimedia.org/wiki/File:Illinois_-_Chicago_-_NARA_-_23939593.jpg), the tower rises well above the ridge of the entrance hall. A low octagon with the tip of its roof near the ridge misses much of that silhouette.

## The evidence

- The [April 1933 Sanborn plan, image 1](https://www.loc.gov/resource/g4104cm.g017901933/?sp=1) supplies the outline, the southern basement extension and the 40, 45 and 60 ft height annotations. The [Official Guide, p. 44](https://archive.org/details/officialguideboo00centu/page/n51/mode/1up) shows the west portico and crown from near ground level.
- The [War Department aerial, National Archives 23939593](https://catalog.archives.gov/id/23939593), local identifier 18-AA-59-36, shows the ridge, the octagonal shaft, the glazing bars and the long skylights on the wings. The lower inscription gives September 29, 1933. The June 1934 stamp at the top records receipt. The air photo postdates the July walk by about three months.
- James H. Charleton’s [National Register nomination, August 1985, section 7](https://npgallery.nps.gov/NRHP/GetAsset/NRHP/87000820_text) identifies white Georgia marble, the glass and steel skylight, the wave ornament at the roofline and the trident. The [west view supplied by Shedd in 1985](https://npgallery.nps.gov/NRHP/GetAsset/NRHP/87000820_photos) shows the silhouette before the Oceanarium addition.
- [PhotonGatherer, January 21, 2015](https://commons.wikimedia.org/wiki/File:Illinois_-_Shedd_Aquarium_-_20150121203027.jpg) shows the north gable, pierced grilles, wave cresting, corner ornaments and stepped cornice. The large north wall is an analogue for the partly obscured south wall. [Sea Cow, July 2, 2022](https://commons.wikimedia.org/wiki/File:Shedd_Aquarium_E.jpg) looks east over the entrance and resolves the metal ribs and blue-green panes. Both modern photographs are [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) and serve as visual references only. Modern additions, banners and rooftop equipment are outside the 1933 study.

## Estimating the height

The camera fits use the terrace as the local datum and place the outer coping 40 ft above it. The aerial gives a west entrance floor about 3.46 m above the terrace, close to the reconstructed 3.58 m stair rise. Taking the other two Sanborn numbers from this raised floor places the entrance ridge at 3.58 + 13.716 m and the drum cornice at 3.58 + 18.288 m. This interpretation brings both features close to their heights in the two views. The map does not explicitly identify those reference levels or give separate heights for the skylight and trident.

| Feature | 1933 aerial, estimated m | 2015 north view, estimated m | Model, m |
| --- | ---: | ---: | ---: |
| Main coping, assumed | 12.19 | 12.19 | 12.192 |
| West eave | 15.06 | 15.11 | 14.716 |
| West pediment peak | 18.16 | 17.74 | 17.296 |
| Octagonal cornice | 21.76 | 21.12 | 21.868 |
| Base of glass | 24.54 | 23.18 | 24.368 |
| Peak of glass | 29.37 | 28.80 | 29.420 |
| Tip of trident | 33.42 | 33.36 | 33.420 |

The decimal places allow a check of the mesh. The two glass-base estimates differ by 1.36 m. Both depend on the same registered outline and assumed coping height, so their agreement elsewhere cannot establish survey accuracy. Perspective, occlusion, lens distortion and the choice of which lip to measure all affect the readings. The 2015 red light makes the exact tip difficult to locate. Four transverse bars in the September 1933 aerial divide the dark glass into five courses. The model shows sixteen divisions across each face in Full and four in Light. The glass tint and the profiles of the raised hip seams are estimates. The skylight diffuses the sky reflection that appears in the clear windows below.

## The terrace and west forecourt

The September aerial shows two flights separated by a level plaza. The upper flight has two narrow handrails, with a broad clear lane between them. The lower flight reaches the curbside walk between two lampposts. On both sides the parapet turns back in steps above patches of dark foliage. The National Register nomination also describes a terrace around the building. The April plan marks the southern extension as basement. The reconstructed terrace crosses its roof, leaving the outer wall of the main hall behind it.

The table uses terrace level as zero. The model carries the previous 2.05 m basement rise around the building, placing the trident about 35.47 m above the approach. The change preserves the roof proportions. The rise, tread counts, baluster profiles, lamp heads, plants and the outline on the far side are estimates. The July scene borrows the approach from the September photograph. The modern lake wing and planting scheme are excluded.

For a check, take a 2370 × 800 pixel crop of the full aerial at (1030, 1550) and scale it to 1300 pixels wide. Use the aerial camera below, converting crop measurements back to full image pixels first. On the north side the upper and lower lips of the **lower** flight fall near (471, 265) and (468, 316) respectively. Intersecting these sight lines with planes at 0 and −2.05 m gives eastings of about 1901 and 1893 m, both near northing −2120 m. The lamp feet near (485, 345) and (836, 350) place the curb roughly 7 m west of the first tread. The two shoulders are regularized about the west portico axis.

## Reproducing the measurements

Use the zero-based point order of `john_g_shedd_aquarium` in [the 1933 context](../../../../data/context/1933.json). Call the three part outlines P (body), T (entrance) and O (octagon), and take C as the mean of the eight octagon points. Image coordinates are in pixels from the upper left, with y increasing downwards.

1. In the full 4367 × 3388 aerial, take a 2130 × 1250 crop starting at (1170, 1040). Use principal point (1030, 650) in the crop. Fit P indices 1 through 12 and then 15 to the following coping points in that order.
2. In the 5745 × 2700 north view, crop 3250 × 460 starting at (1380, 908) and scale to 1680 pixels wide. Use principal point (772, 228) in these coordinates. Retain this same origin for the upper tower, so points above the crop have negative y. Fit P indices 3 through 8 and the horizontal coordinates of T1 and T2 at 14.8 m. Add a weak camera-height constraint with residual `2 * (cameraZ + 1)` in pixels.

```text
Aerial
(566,230) (350,289) (255,289) (185,507) (290,507) (540,581) (540,628)
(820,637) (1215,643) (1483,644) (1460,609) (1663,541) (1605,330)

North
(154,110) (799,77) (866,85) (1212,92) (1313,89) (1454,100)
T1 x = 1501, T2 x = 1674
```

For a point in local east, north and height coordinates, subtract the camera position. Rotate this vector using the intrinsic XYZ Euler angles in degrees, as in SciPy’s `Rotation.from_euler('XYZ', angles, degrees=True).apply(vector)`. For the resulting (X, Y, Z), add `f * (-Y/X, -Z/X)` to the principal point. A least-squares fit of position, angles and focal length gives the following approximate parameters. The residual is the root mean square of individual pixel coordinate errors on the listed controls, excluding the height constraint.

| View | Camera position, m | XYZ rotation, degrees | f, px | Residual, px |
| --- | --- | --- | ---: | ---: |
| Aerial | 1517.969, −2117.359, 136.144 | 2.496404, −17.063862, 2.590155 | 8048.968 | 9.46 |
| North | 1831.856, −1958.440, −0.415 | 0.616783, 1.664978, 49.699141 | 3420.377 | 9.77 |

Hold the horizontal point fixed and solve for the height that projects onto each row. Use T1 for the eave, the midpoint of T1 and T2 for the pediment, O2 in the aerial or O1 in the north view for the cornice, 93% of the distance from C to that same corner for the glass base, and C for both top readings. In that order the aerial rows are 595, 544, 310, 258, 126 and 57. The north rows are 46, 13, −27, −59, −121 and −191. The west floor is at row 806 in the aerial at T1.

Run `node tools/test_museum_campus_1933.mjs` from `4d/` to check the built crown, stair surfaces and museum entrances at both detail levels.
