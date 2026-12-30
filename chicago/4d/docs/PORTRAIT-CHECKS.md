# Portrait checks

These comparisons use the people review stage, the high detail models, the standing pose at two seconds, and the standard one metre view at 15 degrees and 30 degree field of view. Chromium on Linux with software WebGL, 1120 × 800. Baseline renderer a3176fc37a955de8864d956f31f9ad723e5e74e1.

| Isabella | Pale hairline columns out of 133 | Chin hue gap | Neck hue gap | Shoulder hue gap |
|---|---:|---:|---:|---:|
| Daylight | 66 → 14 | 6.33 → 4.50 | 4.42 → 3.20 | 4.14 → 2.87 |
| Overcast | 62 → 9 | 6.45 → 4.14 | 4.19 → 2.53 | 4.23 → 2.39 |
| Lamplight | 69 → 10 | 1.39 → 0.26 | 1.84 → 0.59 | 1.63 → 0.33 |

T-4724 compares absolute hue differences from a cheek patch, in degrees. Skin with a framed color portrait samples two higher cheek patches, bounds the correction and fades it below the shoulders. It uses two more reads from the same texture where active. Isabella's draw counts stayed at 67, 59 and 59 respectively. There is no physical GPU timing here.

T-4798 removes duplicate coverage at solid hair roots. The test counts columns with a brightness peak more than ten levels above both neighbors along the vertical. The dotted streak recedes. Some isolated points remain. John's hat covers the upper brow in the daylight control. T-4799 retains the full forehead and hairline review on Metal.

T-4800 changes the review light only. The previous sun was behind the head but on the opposite side from the visible ear. The low rear light reveals the rim and ear. In this pair, warm red samples in the ear region rise from 0 to 232 and the far eye region falls from 50 to 0. This is a color diagnostic, not a measure of transmission. The old position remains available as backlight-reference. T-4801 requires independent build-server and Mac pictures before the parent can close.

From chicago/4d run `node tools/test_skin_transitions.mjs` for the solid and textured cutout checks. Use `python3 tools/check_skin_transitions.py before/skin after/skin` with Pillow on matching review frames. File names are isabella-daylight.png, isabella-overcast.png, isabella-lamplight.png and potawatomi_woman-backlight.png. Inspect the frames as well as the sample statistics.
