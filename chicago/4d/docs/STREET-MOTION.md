# Street motion in Chicago 4D

Compared against dev at `a81ce541e2d1bb920c19fd046a3968e03c9c627b`. The videos use matched inputs. The crossing is a motion diagram. The other clips use real assets in isolated Chromium WebGL scenes with controlled lights and cameras.

## T-4845 · An 1871 horsecar crossing

When a fast team would occupy the crossing, favor slowing before entering its lane. Keep the existing options once a person reaches the edge. In trial 142, cross3's peak deviation from the path fell from 3.03 m to 0.53 m. Minimum pedestrian clearance from a team in that trial rose from 0.26 m to 0.57 m. The longest wait went from 3.47 s to 1.30 s.

- Run `node tools/test_people_anticipation.mjs` for the original 100 crossings (1,098 people, zero events) plus the new trial 142 assertion. The previous implementation fails that assertion. The team body tests also passed.
- Run the same test with `--from N --json results.json` for N = 0, 100, 200, 300, with and without `--spacing /path/to/old/human-spacing.js`. Among 4,479 pedestrians, stand-offs fell from 26 to 24 (142 and 388). Nine skates and one overlap remained in the extended set. No added event by crossing, person and type. The extended set is diagnostic. Device review remains with T-4320.

## T-4846 · Reflected light on the eyes

Use the existing fitted sphere to correct normals on the shared eye whites. Broaden the secondary reflection on stock whites and filter the lower tear film across a pixel. The sharp corneal highlight, posed head, blink controls and gaze animation are unchanged.

- Matched 3 m Mary LOD1 study, 52 moving-light pairs including a controlled blink. Each frame retained 27 draw calls, 57,367 triangles and 11 textures. A second LOD0 control retained 20 calls, 80,720 triangles and 10 textures. Draw counts do not measure GPU time.
- The full figure stage gave identical pose and timing logs on both runs. The partial blink changed no pixel by more than three codes per channel. The rightward target timed out on both runs, so the final right sample is only a timing control. Mac, build-server and full gaze reviews stay separate in T-4725 and T-4726.
- The eye-specific assertions in `tools/test_human_skin.mjs` passed. The local checkout lacks large full-resolution GLBs for the entire suite. Only provenance hashes changed in the face manifests. `node tools/photo_face_runtime.mjs --check` confirmed 8,000 adult and 12,000 child draws and 27 historical bindings. All 1,419 street assignments reattached unchanged.

## T-4847 · Mounted horses in 1904

Sample the drawn carriageway first for a saddle horse in 1904. Fall back to the existing floor off the road and keep it everywhere in other years. The placement function still samples front, rear and centre. No new geometry, assets or draw calls.

- The new part of `tools/test_riding.mjs` measured the lowest skinned hoof against the road at 32 points in a stride at each of two route starts. The gap went from 265.63–266.41 mm to −0.137–0.106 mm across 64 samples. The off-road Dexter House horse kept its original height.
- In the separate moving shot, a groom travels at 1.4 m/s starting 390.25 m along his route. Across 60 frames at 24 Hz the lowest of 1,120 hoof vertices was within 1 mm of the asphalt. Shown at half speed. This measures support under the horse as a whole. Individual feet can be off the ground.
- Local Node 24 timing of the three support queries and placement with an empty group was about 0.4 µs before and 1.0–1.2 µs after per horse. T-4739 retains independent mounted review.

The complete repository tests and moving-frame uploads run in GitHub Actions. The scoped runs above are supplementary.

[Matched videos, test reports, raw samples and replay scripts](https://github.com/kevinrhaas/chicago-evidence/tree/6cc94682f0ac55a057f0616f86b5255802e906fa/evidence/street-motion-4845-2026-12-31)
