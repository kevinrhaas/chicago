# Water, foliage and faces

These renderer changes refine the existing liberties L-weather-auto-4035,
L-leaf-light-3747 and L-skin-pass-3553. Pool edges, exposure within a crown
and the local shade on a face are visual estimates. They add no new records
or claims about a particular road, tree or person's likeness.

## Reproducing the comparisons

Serve chicago/4d over HTTP. Use the same browser and camera, with the controls below.
Use `realism=0` to disable all three for a visit. An individual switch takes
precedence. No persistent settings are written.

| Study | Page under tools/ | Original view |
| --- | --- | --- |
| T-4704 | rain_pool_study.html or ?close | poolSurface=0 |
| T-4705 | crown_light_study.html | crownLight=0 |
| T-4706 | portrait_folds_study.html or ?person=Otis | skinFolds=0 |

* Rain uses a sample road, the grit material, Booksellers’ Row and an overcast sky.
  It reflects the sky. The street layout is illustrative. On eligible non-touch
  Full boots, the surface supporting a puddle determines its slope. Small
  variations in the road normal no longer poke through. The fine edge and
  moving rings fade by 16 m. Drops use staggered positions and a whole number
  of cycles in 600 seconds to keep the clock wrap smooth. Compare `?still`,
  `?dry`, `?confidence` and `?touch`. In the still foreground sample the mean
  difference between adjacent red values fell from 5.47 to 0.24 on a 0–255 scale.
* The elm uses the existing American elm template, seed 22 and the real leaf
  atlas. In the page console use `draw(true,{close:true})` for the branch.
  Reverse the sun with `draw(true,{reverse:true})`. The direction of the light
  and the reach of each branch estimate exposure. Low-spec foliage skips the
  effect. Confidence and XR disable it, and it fades with daylight.
  Comparing two shader variants gave small raster differences in Confidence
  and at night, less than 0.02% of pixels at a threshold of one green level.
* The portrait page uses the existing adult reconstructions of Frances Glessner
  and Otis Bardwell in fixed light. A light-blocking estimate uses the existing
  skin curvature pass and one normalized byte per vertex on eligible non-touch
  Full boots. Both examples use 14,553 additional bytes. The effect fades from
  1.2 to 3.5 m of camera depth. It excludes photo treatments, painted areas,
  hair and the mouth interior. Check `?far`, `?evidence` and `?touch`.

Run `node tools/test_rain_pools.mjs`, `node tools/test_crown_light.mjs`
and `node tools/test_portrait_folds.mjs`. The first two use Playwright Chromium.
The separate study pages measure controlled views. Counts for calls, triangles
and textures were unchanged in the six comparisons. Additional shader math
and mesh work still need physical GPU and whole-town frame measurements.
