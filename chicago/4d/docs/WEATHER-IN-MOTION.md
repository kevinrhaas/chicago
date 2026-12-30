# Wind and wet streets

## T-4796

Flags and nearby outdoor hems sample the gust field that drives foliage and wind sound. Rain keeps its existing wind response. A west wind of 2.5 m/s gives cloth speeds of 1.90 and 3.21 m/s at the two sample times. The sound envelope rises from 0.361 to 0.882. No new recording or clock is involved. The hem response fades over 8–12 m and stays under 2 cm.

## T-4797

Ultra reuses its reflection pass. Only puddles trace the additional rays, looking for visible opaque surfaces such as lit windows or people. Subjects outside the picture cannot reflect. The fallback stays in place on misses. The night fixture holds at 95 draws and the rainy fixture at 97, with six textures at 1120 × 700. The counts do not measure the extra GPU time spent on puddle pixels.

## Controls and checks

On eligible non-touch Full visits, disable individually with `sharedGusts=0` or `wetReflections=0`. The latter needs active Ultra. The shared default follows `realism=0`.

From chicago/4d with Chromium and Playwright installed, run

```sh
node tools/test_street_rollout.mjs
node tools/test_human_skirt.mjs
GUST_OUT=/tmp/flags GUST_MOTION=1 node tools/test_shared_gusts.mjs
WET_OUT=/tmp/wet WET_MOTION=1 node tools/test_wet_reflections.mjs
```

For a source comparison, set GUST_BEFORE to the prior absolute flags.js path and WET_BEFORE to the prior absolute renderers/web/js directory. Both studies use fixed cameras and clocks with renderer components in controlled scenes. The storefront and walker are simple test geometry.
