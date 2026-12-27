# Street surfaces, color and indoor reflections

The [Full detail rollout](STREET-ROLLOUT.md) enables these four effects
on eligible computers. Use `realism=0` for the old visit. No asset or year data changed.
The wear pattern, the arrangement of the grit and the acoustic dimensions
are reconstructions. They cannot establish how any individual street looked
or building sounded.

| Ticket | URL option | What to compare |
| --- | --- | --- |
| T-4687 | `plankWear=1` | Walk along an 1835 plank sidewalk at shallow sun. One procedural mask slightly darkens rubbed wood, lowers roughness and flattens its normal. It uses the existing grain UVs and seam data, only on the board tops. It fades between 6 and 16 m. |
| T-4688 | `grade=neutral` | Compare the painted trim, skin and sky at a fixed exposure with the standard ACES view. Three.js already has the Khronos Neutral curve. It replaces ACES for ordinary draws, outside XR and Confidence, and cannot be combined with `grade=cinema`. |
| T-4689 | `roomEcho=1` | Listen to a passing team from a building or tunnel. The existing filtered, panned transport audio feeds one shared convolution return on the effects bus. Leave and mute. Check that the return fades on exit and stops on mute. No narration or music is sent to it. |
| T-4690 | `hexGrit=1` | Look along an 1835 earth road. Three rotated samples break up the repeating 1.6 m grit, and the slopes rotate back before blending. Only the fine detail changes. The original single read returns at 18 m, with four reads in the 12–18 m blend. Check surface contrast, flicker and GPU time in motion. |

The sound model mirrors a source through a 6 × 9 × 3.6 m room or a
7 × 22 × 5 m tunnel. It omits direct arrival and bounds the sum of absolute
reflection weights to one before a 16% or 24% send. The two examples share a
fixed source and listener layout in relative coordinates. They use the existing
room classification and its transition weight, without a survey of each room.
Only one response can be active. The optional buffer uses at most 153,600 bytes
at 96 kHz. The browser’s internal convolution storage is additional.
Unsupported audio contexts keep the direct path.

## Reproduce

From `chicago/4d`, run `node tools/test_street_surface.mjs` and serve this
directory locally with `python3 -m http.server 8000 --bind 127.0.0.1`.
Open [the study](http://127.0.0.1:8000/tools/street_surface_study.html)
and select one control at a time. Add `confidence=1` for a grade control.
The test scene uses existing timber maps, the road shader and the grit generator
on isolated sample geometry. The color chips are test objects. A numerical
impulse runs silently in an OfflineAudioContext and reports the first and last
sample above 0.000001 after starting at sample 3,840. This measures the return
alone. It does not demonstrate the result with a real team or listener.

A full walk on a Mac and iPhone, sound checks on speakers and headphones,
mobile memory, gray-card matching and frame timings remain to be measured.

## Technique references

- [Material Maker](https://rodzill4.github.io/material-maker/doc/node_miscellaneous_material.html) inspires sharing material signals. The mask is evaluated in GLSL using existing textures.
- [Khronos PBR Neutral](https://github.com/KhronosGroup/ToneMapping/tree/main/PBR_Neutral) is already implemented in the project’s pinned Three.js.
- [Image sources in pyroomacoustics](https://pyroomacoustics.readthedocs.io/en/pypi-release/pyroomacoustics.room.html) inform the independent small JavaScript model.
- [Mikkelsen’s hex tiling](https://github.com/mmikk/hextile-demo) informs the independent triangular interpolation in the road shader.
