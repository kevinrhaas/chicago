# T-4534 · A continuous walk from State and Madison to the river, 1871

The walk follows the west footway of State Street from Madison (E 826.2, N −522) to
the swing span's pivot line on the State Street bridge (E 815.8, N 68.5), 600 m, and
back. It was recorded on the published city, with its own walker, clock, crowd,
traffic and renderer, at walking pace (4.47 m/s) in quarter-second frames.

Two kinds of things changed late or abruptly on the still street. Both are fixed:

1. **Shop boards snapped between their blurred and sharp copies.** The close-up
   repaint pool (T-4120) swapped a hanging or pier board from the street atlas to its
   sharp repaint in one frame on the way up, and back in one frame on the way past.
   Four snaps were seen on the Full walk out, three on the Full walk back, one on
   the Light walk out and two on the warm switch. The sharp copy now dissolves over the atlas copy in 450 ms with a
   4 × 4 ordered dither, and dissolves away again when you walk out of reach or the
   pool needs its room.
2. **Far telegraph poles turned from a T into a ladder.** The far pole drew one
   crossarm; the near pole draws five. Every pole switched with a visible jump at
   about 60 m, every nine seconds of walking (ten times on the Light walk back). The
   far pole now draws all its arms as plain boxes, at most 48 more triangles a pole
   (382 poles in the 1871 city). The insulator pegs still arrive at the switch; at
   that distance they are under a pixel's width and the finder no longer sees them.

Nothing else on the still street appeared late, floated or jumped: no façade, no
shadow, no tree, no lamp. People and traffic are covered below.

## Settings

| | |
|---|---|
| Town | 1871, Sunday 8 October, 16:00, seed 3654, Free roam from Home |
| Light | 390 × 780, touch (`isMobile`, `hasTouch`), the phone's native Light tier |
| Full | 1280 × 800, Full |
| Warm switch | the Full page after its settle: held 10 s while switched to Light, Light walk out, held while switched to Full at the bridge, Full walk back |
| Frame | the walker walks the frame's real elapsed time, at most 0.25 s (the app's clamp), in 0.05 s steps; then one `step()` of the app |
| Renderer | SwiftShader (cloud, no GPU): about 0.7 s a Light frame and 8–10 s a Full frame, so the recordings play in quarter-second steps |
| Finder | still town drawn from pose k and k−1 with everything clock-driven hidden; 8 × 8 blocks over 24 steps; a connected run over 0.2 % (Light) or 0.4 % (Full) of the frame is a finding |

The Light pass never loads Ultra or Full; the mobile check stands on its own.

## Findings

Times are seconds from the leg's start; the pose is local east, north in metres.

| # | Pass, leg | Time | Pose | What | Disposition |
|---|---|---|---|---|---|
| 1 | Light out | 1.00–1.25 | 825.9, −517 | WATCHES & JEWELRY hanging board, blurred → sharp in one frame | Fixed here (dissolve) |
| 2 | Full out | 3.50 | 825.6, −506 | SURGICAL pier board, blurred → sharp | Fixed here |
| 3 | Full out | 17.50 | 824.3, −443 | BUTCHER board, sharp → blurred on walking past | Fixed here |
| 4 | Full out | 37.25–38.00 | 822.7, −355 | GROCER boards, sharp → blurred | Fixed here |
| 5 | Switch out (Light) | 45.00 | | … S & OIL CLOTHS fascia, blurred → sharp | Fixed here |
| 6 | Full back | 93.5, 114.25, 128.0 | 822.6, −347; 824.3, −440; 825.5, −501 | GROCER, BUTCHER and SURGICAL, sharp → blurred as you pass | Fixed here |
| 6a | Switch back (Full) | 73.5 | | PLUMBERS & GAS FITTERS A-board, blurred → sharp | Fixed here |
| 7 | Light back (10×), switch out | every ~9 s | | far telegraph pole: one arm → five arms | Fixed here |
| 8 | Light out and back | 74.5, 110.0 | 820.3, −190; 823.9, −420 | footway drops 0.34–0.42 m to the crossings at Randolph and Washington; the eye follows in one frame | Eased by the walker's step ease (T-3442); camera height matches the eye by the next frame. Not a defect |
| 9 | Light back | 109.5 | 823.8, −418.6 | the walker stood still for one frame at the 0.42 m step up south of Washington, then climbed it | Recorded; no fix |
| 10 | Light, both legs | throughout | | carded figures (e.g. the household at State and Madison) stayed without a body | A harness effect: humans.js builds figures a few ms per animation frame, and a software renderer gives it few frames. `--build-slice` (as T-4107) helps but does not catch up. Person-specific, T-4315 / T-4323 |
| 11 | Full back, switch back | first 5 s | on the bridge | river ripples | The finder's own clock; not a defect |
| 12 | Full | memory | | three Full pages at once ran the 15 GB cloud out of memory | Phone and page memory belong to T-4009 |

**The warm switch itself** (held at one pose, 40 frames each way): Full to Light and
Light to Full each change the street in one frame (1.3 % and 1.4 % of the picture
over the threshold), settle in the next (0.24 %, 0.09 %), and nothing arrives after
that. Light draws no telegraph wires at all, so the wires go with the switch; that is
the tier's choice, not a late load.

## After the fixes

The same walks on the same published city with both fixes applied:

| Pass, leg | Frames | Frames over 0.25 % before | After | What remains |
|---|---|---|---|---|
| Full out | 534 | 6 (four board snaps; one pole over two frames) | 0 | nothing |
| Full back | 533 | 5 (three boards over four frames; one A-board) | 1 at exactly 0.25 % | the PLUMBERS A-board half-way through its dissolve |
| Light back | 532 | 10 (poles) | 0 | nothing |
| Light out | 533 | 2 (one board over two frames) | 1 at 0.26 % | WATCHES & JEWELRY finishing its dissolve, half in one frame earlier |

(The river's ripples in the first five seconds on the bridge are left out of both
columns.) The dissolve still changes about half a board in a quarter-second frame;
at the app's own frame rate that is spread over some 27 frames.

The carded figures still outrun the cloud's renderer: even with `--build-slice 100`,
up to 18 of 22 carded actors near the Full walk were waiting for a body at once
(`census.humans` in each row), most of them household members 15–25 m off. How long a
figure waits on a real GPU, and how it looks while it waits, is a person-specific
question this walk cannot answer on software rendering; it belongs to T-4315 / T-4323.


## People, horses and wheels

The per-frame census counts the crowd's tiers, the waiting and stand-in figures,
and the town's carded actors and their builds. No crowd tier changed on either
walk. Horse cars and hacks run on State Street between Madison and Lake (the State
Street line ends at N −114 to −121); the walk passes them on the street beside it.
Nothing drives over the State Street bridge in the 1871 driven rounds or horse
railways, so no driven crossing was staged (T-4486 found the same). The finder does
not judge things that move on their own clock; they are judged from the clips, which
sit beside the findings for review. A look through the Full clips found people on both
footways and horse cars on State in every stretch, and no moving defect to file; a
person-specific one would belong to T-4315 or T-4323.

## Controls

The T-4486 street circuit and the T-4488 fixed views use the same modules on
fixed poses; neither moves the camera, so neither sees a detail switch. This walk
reuses their bridge offset (10.30 m) and keeps its poses on the walk surfaces of
`data/context/1871.json` (`state_street_0193__5050..5059`), which T-4537 can reuse.

## Seen on the way, owned elsewhere

* Awning undersides show a diagonal shading seam across their two triangles
  (the look pass, T-4537).
* The walker passes through telegraph poles on the footway.

## Reproduce

```
bash tools/publish.sh
node docs/RESEARCH/T-4534/walk.mjs --out /tmp/t4534 --passes light
node docs/RESEARCH/T-4534/walk.mjs --out /tmp/t4534-full --passes full --area 0.004 --build-slice 100
node docs/RESEARCH/T-4534/walk.mjs --out /tmp/t4534-switch --passes switch --area 0.004
node tools/test_sign_closeups_1871.mjs
```

Run at most two Full pages at once in the cloud. Each writes `frames/`, `findings/`
(both pictures of every finding), `clips/*.mp4` and `trace.json` with every frame's
pose, timing and census.

The recordings of 2026-12-24 (comparable before and after clips of every leg, the
pictures above and every trace) are in kevinrhaas/chicago-evidence under
`evidence/T-4534/`.
