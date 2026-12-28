# Street light and motion

[Seven matched pairs, synchronized flag video and test logs](https://github.com/kevinrhaas/chicago-evidence/tree/d3c7af43ee2e9b2bfd044430e04eadee076a804d/evidence/street-light-and-motion-4713-2026-12-28)

The existing visit selector enables these effects on eligible Full visits without
touch. Change a query setting and reload to compare. `realism=0` switches off
the family defaults. Each individual option can override its own default.

* **T-4713** · `flagCloth=0` returns to the previous flag motion. Wind pressure
  lifts the loose edge and the existing weather control drives the speed.
  The cloth comes to rest at zero wind. Fold lighting follows the displaced
  surface. The staff and foot limit the drop on short rooftop mounts.
  The separate fair flag systems keep their own motion.
* **T-4714** · `lampFalloff=0` restores the previous 1871 and 1904 street lamps.
  The existing halo and ground draws share one texture. Lantern height sets
  the pool profile. The glass emits less light around a bright core and the
  iron frame still masks it. The larger halo covers more pixels.
* **T-4715** · `windowGlass=0` restores the earlier detailed 1871 panes.
  At a glancing angle the glass reflects more of the opposite street and
  transmits less light from the room. The treatment adds small variations
  in reflected direction. The fronts in the reflection are approximate.
  Room assignments, window plans and period designs remain unchanged.

## Reproduce

Run these commands in `chicago/4d` with Playwright and Chromium installed.
Set `PW_EXECUTABLE` for an alternate Chromium path.

```sh
node tools/test_street_rollout.mjs
FLAG_OUT=/tmp/flags FLAG_MOTION=1 node tools/test_flag_cloth.mjs
LAMP_OUT=/tmp/lamps node tools/test_lamp_falloff.mjs
WINDOW_OUT=/tmp/glass node tools/test_window_glass.mjs
```

The studies compare each switch off and on. To check the previous source as
well, set `FLAG_BEFORE`, `LAMP_BEFORE` and `WINDOW_BEFORE` to absolute paths
to the original `flags.js`, `street-furniture.js` and `city-weather-1871.js`
respectively. The linked captures use baseline `bc06703c99333849c3a7f9b700dceb853030de2e`.
The film compares 144 synchronized frames at 24 fps with a 3.2 m/s wind.

## Scope of the measurements

The studies use production renderer modules in Chromium with SwiftShader on a
test staff, a ten-lamp street and a test shopfront. Fixed camera, lighting and
layout within each pair isolate the effect. The fixtures make no claim about
the location of any particular shop or lamp.

| Study | Draw calls in either version | Triangles in either version |
| --- | ---: | ---: |
| Flag with staff and sky | 4 | 1,166 |
| Ten street lamps and surrounds | 11 | 23,528 |
| Shopfront by day | 79 | 858 |
| Shopfront at dusk | 63 | 686 |

The flag study checks calm, wind changes, pause, anchoring and short staffs.
The lamp study checks daylight and fire extinguishing. The glass study checks
Confidence mode. All three check the disabled image against the prior source
when supplied. The effects add shader or pixel work. These counts cannot
predict full-town frame time on a physical GPU.
