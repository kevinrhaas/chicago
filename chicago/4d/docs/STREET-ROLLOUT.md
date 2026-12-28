# Street realism on dev

T-4700 through T-4703 follow the twelve street studies (T-4687 through T-4698).
This changes rendering and playback only. The same inferences and limitations in the
individual studies apply. No new historical data, recordings or assets.

## Comparing visits

Start at Full detail on a computer eligible for Ultra, without touch input.
Compare the same scene with `realism=0` and with this parameter removed.
Keep the hour, weather, camera, seed, detail and Ultra setting fixed.
The profile is selected at boot to keep rebuilt tiles consistent. Reload after
a detail change to compare profiles. Inspect `window.__chicago4d.streetRealism`
to see what the visit requested. Actual draws still depend on the scene.
An individual switch takes precedence over the profile. Use zero to remove
one effect or one to isolate it with `realism=0`. The color control takes a name.

| Scene | Full on an eligible computer | How to compare |
| --- | --- | --- |
| 1835 earth roads and boardwalks | Vary the grit and surface wear | `hexGrit=0`, `plankWear=0` |
| Normal color view | Neutral tone mapping | `grade=aces` returns to ACES. The cinema option is separate. |
| Inside rooms and tunnels | Reflections from transport where wall audio exists | `roomEcho=0` |
| Free walkers and detailed vase elms | Carry turns through a stop and shape the root collar | `momentum=0`, `rootDetail=0` |
| 1904 Glessner House and 1871 Clark Street | Static reflections and flow around the pier | `paneRefl=0`, `pierFlow=0` |
| Ultra daylight | Sunward haze and an 1871 brick tint | `sunHaze=0`, `brickBounce=0` |
| Great Fire with compatible Ultra depth | Soften smoke against roofs | `softSmoke=0` |
| 1893 fair | Original avoidance | `reciprocal=1` opts into shared turns |

The rollout never turns Ultra on. Phones, headsets, weak or memory-saving
systems and lighter boot tiers keep their normal defaults. The smoke copy
can add 9.9 MiB at 1080p. Check a whole-town walk, speaker and headphone
playback, and physical device performance separately.

## Reproducible checks

Run `node tools/test_street_rollout.mjs` for defaults and overrides. The isolated
study pages have no town boot, so their switches still default to off.

* T-4701. Run `node tools/test_reciprocal.mjs`. The shared turn allows 120 ms
  for velocity filtering. The eight 30 and 60 Hz controls improve separation
  six times and tie twice. At 24 and 25 Hz the original choices take over.
  Other angles and arrival times can still reduce clearance. Keep this optional.
* T-4702. Run `node tools/test_grit_contrast.mjs` with Playwright Chromium.
  On the 4 m overhead fixture, brightness standard deviation was 23.24
  before rotation, 20.22 with the first blend and 23.32 after correction.
  At the 1.6 m repeat the horizontal correlation fell from 0.845 to −0.014.
* T-4703. Run `node tools/test_street_optics.mjs`. In the street optics study
  page compare `draw('backlit', true, 3.99)` and `draw('backlit', false, 3.99)`,
  then repeat at 4.01 m. The wall facing away from the light no longer adds
  a red tint on either side of the grid boundary. This is a test layout.
