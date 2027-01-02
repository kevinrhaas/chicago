# Street light and fair crossings

The [rollout](STREET-ROLLOUT.md) enables T-4696 and T-4697 on eligible visits. T-4698 remains opt-in. Each needs
a computer eligible for Ultra and Full detail. They skip XR and confidence
view. No setting, material record, route, floor plan or population changes.
The lighting trials also require Ultra and daylight. They stand down inside
a room, during the Great Fire and in its aftermath.

## T-4696 · Reflected light on Lake Street

Open `?year=1871&ultra=1&brickBounce=1`. Compare shaded fronts west of Clark
with the same hour and camera at `brickBounce=0`. Move along the walk, then
turn so the sunlit side leaves the frame. Watch for leaking through corners.

A grid of 32 by 32 street-level samples spans 64 metres. Each sample looks
in eight directions up to 32 metres for the first occupied cell. A building
cuts off the ones behind it. Height, distance and the direction toward the
sun estimate diffuse fill. A brick face returns more red than a stone one.
The grid is fixed to town coordinates and recentres in 8 m steps. Only the
nearest 24 m receive the result. Uploads use a 4 KiB RGBA8 texture.

The [WebGL light field study](https://github.com/Global-Illuminati/Precomputed-Light-Field-Probes)
inspired the use of nearby irradiance and visibility together. Here the
simplification is substantial. The sources are the context kit's footprint
records. The tint is reconstructed, rather than sampled from a photograph.
The field misses standalone landmark blockers, narrow gaps, vertical detail
and cast shadows on sources. Depth normals and the surface brightness steer
a correction after tone mapping. Check roofs, thin walls and interiors seen
through doorways. A physically accurate radiance solution would need more
than this field.

## T-4697 · Sunward haze

Open `?year=1893&ultra=1&sunHaze=1`. Compare looking toward the sun and away
from it across the Basin. Turn in place to check that the effect follows
the sun. Compare at the horizon and after dusk as well.

[Takram’s atmosphere work](https://github.com/takram-design-engineering/three-geospatial/tree/main/packages/atmosphere)
suggested the test of angular contrast. This uses an analytic forward lobe
with a chosen asymmetry of 0.65, the scene's fog color and the existing
sun direction. It starts at 45 m and fades as the town's exponential fog
becomes opaque. No new target or sky model. This adjusts the final image
and cannot model cloud shadows or atmospheric multiple scattering.

## T-4698 · Shared avoidance

Open `?year=1893&reciprocal=1` on Full detail and compare the same walkers
approaching a fair entrance. Ultra rendering is optional. Watch for reversals,
waiting and separation when three or more paths meet.

[ORCA](https://gamma-web.iacs.umd.edu/ORCA/) suggests dividing a velocity
correction between walkers. The spacing pass estimates closest approach,
then gives each solitary walker half the missing clearance as a velocity
constraint. Up to four imminent encounters add a bounded penalty to the
current heading and pace choices. The existing collision, team, sill and
party logic stays in place. This approximation does not guarantee separation.

T-4742 keeps the shared step to open ground: nobody on a door sill in sight, no
wall within 4.5 m, nobody standing within 1.5 m. Played over 4,000 crossings
(800 at doors and in streets, 3,200 on an open fair court), off and on:

| | 30 Hz off | 30 Hz on | 60 Hz off | 60 Hz on |
|---|---|---|---|---|
| bodies overlapping | 13 | 12 | 12 | 11 |
| stand-offs | 51 | 56 | 64 | 59 |
| skating feet | 50 | 40 | 56 | 42 |
| mean nearest pair, court (m) | 0.677 | 0.685 | 0.678 | 0.688 |

Stand-offs at 30 Hz are not better, so it stays off by default and in 1893 only.
Three of the added ones were followed: a walker reaching a finishing spot where
two others already stand.
No external code, clips, trained model, recordings or additional images
enter the town in any of these trials.

## Reproduction and limits

From `chicago/4d`, run:

```sh
node tools/test_street_optics.mjs
node tools/test_reciprocal.mjs
node tools/test_ultra.mjs
node tools/test_human_spacing.mjs
node tools/test_people_anticipation.mjs
python3 -m http.server 8080 --bind 127.0.0.1
```

Visit [the fixed comparison](http://127.0.0.1:8080/tools/street_optics_study.html).
For each effect toggle off, on and off again. The near shot uses Booksellers’
Row with an offscreen brick wall supplied to the field. The distant shot
repeats that asset for depth. Neither layout represents the historical street.

At 960 × 600 Chromium SwiftShader returned identical reset images for both
effects. Each single-effect shader also matched its combined-study image
and the original shader matched both controls. The near view used 17 draws
and 11,974 triangles, the distance view 101 draws and 95,750 triangles.
The separate Lake Street plan check sampled 73 nearby records and found
brick tint at 221 of 1,024 positions after T-4703 using a fixed southerly sun.

Eight controlled three- and four-way crossings at 30 and 60 Hz had 65
steering reversals before and 55 after. Closest separation improved in six,
and tied in two after T-4701. The staggered four-way 60 Hz case now holds 0.709 m. Neither version froze for a second. These are synthetic traces.
The default 100-crossing regression still reports two skating events,
within its existing ceiling.

Full-town walking comparisons, actual fair traffic, frame pacing on a Mac
and phone memory checks remain unverified.
