# Outdoor light at walking distance

[Six matched pairs, river motion and test logs](https://github.com/kevinrhaas/chicago-evidence/tree/44b6ce9ebb78073db231ddb8c14b8e322fda63d5/evidence/outdoor-light-4708-2026-12-27)

These three options follow the existing street realism selection at boot. They
default on for eligible Full visits without touch. Append `barkRelief=0`,
`riverGlint=0` or `cloudRims=0` to the query to compare individual effects.
Reload after each change. `realism=0` disables the defaults for the whole family.
An explicit individual setting overrides that default.

* T-4708 compares rough bark against mip level four of the same photograph.
  The extra sample brings out grooves and pale ridges without moving vertices.
  Its weight fades between 2.5 and 6 m. Check the same tree in dry and wet light.
* T-4709 uses the slope of the six existing 1871 river waves for direct sunlight
  as well as the sky reflection. Unresolved waves broaden the highlight.
  Check the lake, Light mode, night and Confidence for unchanged output.
* T-4710 uses the existing cloud optical depth to separate warm, thin edges
  from deep shade when the sun is low. Noon, moonlight, overcast skies and the
  shadow pass keep the previous response. The horizon patch warning now checks
  the exact shader expression inserted by the renderer.

## Reproduce the component checks

From `chicago/4d` with Playwright and Chromium available, run the commands below.
Set `PW_EXECUTABLE` if using a separate Chromium executable.

```sh
node tools/test_street_rollout.mjs
node tools/test_bark_relief.mjs
SKY_DIR=/tmp/sky-study node tools/test_cloud_rims.mjs
RIVER_OUT=/tmp/river-study RIVER_MOTION=1 node tools/test_river_glint.mjs
```

Set `RIVER_BEFORE` to an absolute path to the prior `river-water-1871.js` to
compare the unmodified module as well as the disabled switch. Open
`tools/bark_relief_study.html` through a local server rooted at `chicago/4d`
to toggle the elm study. The row of trees is a test arrangement.

## What the captures measure

The baseline is `990bec896afe49ea1adc6bbf51f4b74f1d1d4ce9`. Each pair holds
camera, time, exposure and light fixed. Chromium with SwiftShader rendered the
components in isolation. Both versions use two draws and six textures for the
elms, one draw and two textures for water, and one draw and eight textures for
the sky after eight bake calls. Extra shader work can still affect frame time.
These tests do not measure a full town or a phone GPU.

At 24 fps, compare each frame with the frame six steps later. Of pixels above
200 in luma, the share below or at that threshold after 250 ms averaged 3.78%
before and 42.54% after across the 138 pairs. This measures movement of
highlights at one fixed viewpoint. It is sensitive to exposure and threshold.
