# A walking restart, a blink and a moving tail

Compared with dev `12d33d253e74c83dbf4494bdd18a68d545a51d7e`. The clips are controlled Chromium WebGL replays using real rigs, clips and rendering code. They show isolated figures with the same camera, model and lighting before and after. The rider study also includes the street mesh.

## T-4858 · Restarting the arm swing

Let the arms recover their phase over 200 ms when a walk interrupts its closing step. Only that transition uses the correction. In a 60 Hz Otis replay, a one-frame pause at 1.95 s was followed by 152.6 mm of wrist travel relative to the shoulder in one frame. It is now 3.02 mm. The clip shows the change at quarter speed. Both runs used 14 draw calls and 49,402 triangles per frame.

The added test in `tools/test_human_gait.mjs` checks restarts at 30, 60 and 120 Hz and requires the arms to resume swinging. A separate 60 Hz sweep used three LOD1 bodies, 24 phases and pauses of one, five and ten frames. Median first-frame travel fell from 37.44 to 1.66 mm. Two of 216 cases had slightly larger first steps. Peak wrist speed over the following half-second increased in none. Action-layer timings varied with host load.

## T-4859 · Eyelid contact

A frame step can span the entire 33⅓ ms closed interval. Preserve contact for one sample when that happens up to a 70 ms step. Hold the pose at zero time and keep the clock running normally. Long gaps still use the current pose. The added test in `tools/test_human_life.mjs` exercises a real idle clip at 15 Hz, 20 Hz and uneven intervals.

Across three 75-second Mary LOD1 replays, full contacts went from 16/26 to 26/26 at 15 Hz, 8/21 to 21/21 at 20 Hz and 16/22 to 22/22 at uneven intervals. The 24, 30 and 60 Hz controls were unchanged. The clip pauses on a missed contact at 3 m. Both versions used 26 calls, 56,970 triangles and 11 textures. Local idle updates took about 12 µs each.

## T-4860 · Mounted horses

Animate two existing tail bones. The dock moves with the walk and the tip follows. A separate per-horse sequence varies occasional swishes. Reduced motion restores the rest pose. Timing is illustrative. The new part of `tools/test_riding.mjs` checks the walk, staggered swishes, repeatability, held poses, reset and unchanged limb rotations.

The 1904 groom clip shows 78 pairs at half speed. Maximum lateral change was 6.0 cm during ordinary walking and 22.1 cm in the swish. The closest sampled tail and hind-leg vertices stayed 4.26 cm apart. This sampled distance is not a continuous collision test. Lowest-hoof gap stayed within 1 mm. Both versions used 80 calls and 139,816 triangles. The local tail update took about 0.4 µs per horse.

## Verification limits

The new regression sections passed locally with Node 24. Full checkout tests run in Actions. Draw counts and CPU samples do not establish device frame times. The separate device, gaze and mounted reviews remain open.

[Matched clips, measurements and replay scripts](https://github.com/kevinrhaas/chicago-evidence/tree/123222fd53db2ba0664b14e8e72c2086d5490144/evidence/animation-4858-2026-12-31)
