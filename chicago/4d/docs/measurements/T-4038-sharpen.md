# T-4038 — a sharpen pass on frames the governor draws softer: what it costs, what it wins

Read 2026-12-06 on the T-4038 branch (off dev @ cdb53f408) with
`tools/measure_sharpen.mjs`, source tree, 1904 at the Glessner house, every reading of
one frame taken in one synchronous call so nothing moves between them. Raw rows:
`t-4038-sharpen.json`. The runner has no GPU: SwiftShader rasterises on the CPU, so
**read the milliseconds as shares of the frame** (T-2099-still-frame.md § the method).

- **Desktop** = the owner's weak-PC class (Bill's UHD 630): 1280x800 at dpr 1, Balanced,
  Sharpness Low, so the cap is 1 and Fast pacing draws a moving frame at 0.55, a still
  one at 0.67.
- **Phone** = 390x780 at dpr 3, touch, Light, Sharpness Low (the phone default since
  T-2110): cap 1, so the browser already stretches the canvas 3x, and the governor's
  floor (0.67) stretches it 4.5x.

**What is read.** Each frame is read back and stretched to the full-scale canvas the way
the browser stretches a smaller drawing buffer (bilinear), then compared with the
full-scale frame. EDGE = mean luma gradient as a share of the full frame's (how sharp it
reads). ERR = mean absolute luma difference from the full frame (0..255). The pay-off is
the scale an unsharpened frame would need to reach the sharpened frame's EDGE, and what
the scene costs there against here.

## The rows

Desktop (weak-PC stand-in):

| scale | buffer | scene ms | pass ms | pass / scene | EDGE off | EDGE on | ERR off | ERR on |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
| 1.00 | 1280x800 | 2887 | (never run) | | 100 % | | 0 | |
| 0.90 | 1152x720 | 2714 | 20.3 | 0.7 % | 71.4 % | 91.5 % | 3.04 | 3.26 |
| 0.80 | 1024x640 | 2231 | 18.5 | 0.8 % | 66.9 % | 86.2 % | 3.37 | 3.54 |
| 0.67 | 857x536 | 1649 | 11.2 | 0.7 % | 60.3 % | 77.6 % | 3.86 | 4.01 |
| 0.55 | 704x440 | 1945 | 9.6 | 0.5 % | 53.4 % | 68.6 % | 4.45 | 4.58 |

Phone (Light, Low):

| scale | buffer | scene ms | pass ms | pass / scene | EDGE off | EDGE on | ERR off | ERR on |
|---:|---|---:|---:|---:|---:|---:|---:|---:|
| 1.00 | 390x780 | 598 | (never run) | | 100 % | | 0 | |
| 0.90 | 351x702 | 474 | 6.3 | 1.3 % | 70.4 % | 89.4 % | 3.62 | 3.89 |
| 0.80 | 312x624 | 423 | 6.6 | 1.6 % | 66.4 % | 84.5 % | 3.91 | 4.13 |
| 0.67 | 261x522 | 415 | 4.1 | 1.0 % | 60.2 % | 76.6 % | 4.49 | 4.68 |
| 0.55 | 214x429 | 418 | 3.0 | 0.7 % | 53.8 % | 68.4 % | 5.12 | 5.32 |

(The scene column is SwiftShader and noisy: the desktop 0.55 row read slower than 0.67,
and the phone flattens below 0.8 where the CPU side and the shadow map dominate. The pass
column is steady.)

## The pay-off

| | sharpened reads like (unsharpened scale) | scene ms to get there | pass ms | pays |
|---|---:|---:|---:|---|
| desktop 0.67 (Fast, standing) | 0.92 | +1103 | 11.2 | yes |
| desktop 0.55 (Fast, moving) | 0.84 | +466 | 9.6 | yes |
| phone 0.67 (Adaptive floor) | 0.92 | +85 | 4.1 | yes |
| phone 0.55 | 0.85 | +31 | 3.0 | yes |

Every reduced row pays, by ten to a hundred times: the pass costs 0.5-1.6 % of the scene
it sharpens, and buys the edge contrast of a frame drawn at 0.84-0.97 of full scale.
ERR rises by 0.13-0.28 of 255 (3-7 %): a sharpen steepens the edges the stretch blurred,
and cannot put back pixels that were never drawn. RCAS's limiter keeps it from ringing
(no row's ERR rose by a tenth). So it ships **on by default**, with Settings › Graphics ›
Sharpen when softer to turn it off.

**At full scale it would over-sharpen** (EDGE 142 % of the full frame), which is one more
reason it never runs there: at rest, under Fixed, for a capture, a photo or the welcome,
and in a headset the frame is drawn exactly as before.

## Memory

One RGBA8 copy of the reduced drawing buffer, held only while the governor is below full
scale and let go the frame it returns: 2.5 MB on the weak PC at 0.55 of 1920x1080
(1056x594), 1.2 MB at 1280x800 x 0.55, 0.5 MB on the phone at the 0.67 floor (261x522).
No new render target and no depth buffer; the frame keeps its multisampling and tone
mapping because the scene is still drawn to the canvas as before.

## Not read here

No real GPU. On the UHD 630 the pass is a copy and a five-tap fetch over at most 0.6 MP;
its share should be smaller than SwiftShader's, since a GPU shades the scene's PBR
materials far more slowly relative to a texel fetch than a CPU rasteriser does. The
owner's PC can read it as fps with `tools/measure_frame_costs.mjs --pacing fast`, against
the same turn with `?sharpen=0`.

## Read it again

    node tools/measure_sharpen.mjs --years 1904 --only desktop --reps 3 --shots /tmp/sharpen
    node tools/measure_sharpen.mjs --years 1904 --only phone --reps 3 --shots /tmp/sharpen
