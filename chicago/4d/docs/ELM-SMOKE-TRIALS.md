# Close elms and smoke edges

See the [Full detail rollout](STREET-ROLLOUT.md) for defaults and rollback. No source assets, simulation clocks, planting records, fire sites or wind rules change.

## T-4694 · Root detail

Use `?year=1904&rootDetail=1` at Full detail beside a mature parkway elm. Compare the same foot and forks with `rootDetail=0`. The current generator already has a fluted root collar, a joined leader and seeded irregularities. Following the [TurboTwig](https://github.com/3merillon/turbotwig) approach of shaping junctions at generation time, the trial rounds the lower three rings together and gives stout limbs an extra lip. On the close template only, the bark follows height through the root flare. The planting radius still limits every toe. Where there is little room between the bole and that limit, the difference can be subtle. The profile is reconstructed.

Run `node tools/test_elm_collar.mjs` for eight comparisons across four seeds in summer and winter. The close study uses seed 22 and the existing bark maps, without the additional grain layer. It drew 29,818 wood triangles before and 29,968 after. This is the wood template alone. Check transitions while walking away from the real tree before adopting the setting.

## T-4695 · Smoke against solid surfaces

Use `?year=1871&ultra=1&softSmoke=1` with Full detail and the Great Fire running. Check a near roof against the same timestamp. The trial applies the soft particle technique used by [three.quarks](https://github.com/Alchemist0823/three.quarks) to the existing sorted smoke cards. The distant plume system stays unchanged. No third-party code or texture was added.

A depth blit just before the batch avoids sampling an attached texture. The first 65 cm of clearance fade smoothly. That length is an illustration, not a measured smoke density. Only a compatible perspective Ultra target at or below 4,194,304 pixels can supply the snapshot. Its depth and unused red channel add five bytes per pixel (about 9.9 MiB at 1920 × 1080), outside the Ultra counter itself. The copy dies on frame disposal, resize or fire disposal. The captured cost excludes driver overhead and blit time.

Serve chicago/4d over HTTP and open `tools/elm_smoke_study.html`. Each pair uses a fresh deterministic fire, a sloping test roof, the real Ultra pipeline, a resize and five updates. Test single sample and four samples. The returned window.study reports three scene draws and five puffs on each side at 720 × 480. The test checks GL errors, a changed frame and equal scene draw counts. It cannot establish Mac frame time or phone memory safety. Real scenes, hardware and context restoration still need testing.
