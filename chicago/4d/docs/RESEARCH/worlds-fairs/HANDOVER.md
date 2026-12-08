# Chicago 4D World’s Fairs handover

December 7, 2026

## Live on dev

Both fair doors and the launcher were verified on the official dev site. The four established years display **OPEN**. The two fairs display **IN DEVELOPMENT** and use the same tile size as the other years. [Launcher](https://dev.chicago.polecat.live/4d/dev/) · [1893](https://dev.chicago.polecat.live/4d/dev/1893/) · [1933](https://dev.chicago.polecat.live/4d/dev/1933/) · [Launcher PR #2737](https://github.com/kevinrhaas/chicago/pull/2737)

| Work | What landed | Merged PRs |
| --- | --- | --- |
| 1893 Columbian Exposition | Eight reproducible dated map traces, Jackson Park and Midway terrain, four basins, Wooded Island, 27 surrounding routes and 13 storefront bays near the 57th Street gate. | [#2716](https://github.com/kevinrhaas/chicago/pull/2716) · [#2728](https://github.com/kevinrhaas/chicago/pull/2728) · [#2731](https://github.com/kevinrhaas/chicago/pull/2731) |
| 1933 Century of Progress | Registered April Sanborn maps, Burnham Park and Northerly Island terrain, and 40 period-mapped routes with 235 dry street sections. The context reuses 19 date-checked Prairie Avenue alignments from 1904. | [#2729](https://github.com/kevinrhaas/chicago/pull/2729) · [#2730](https://github.com/kevinrhaas/chicago/pull/2730) · [#2742](https://github.com/kevinrhaas/chicago/pull/2742) |
| 1871 touch Light | Cold and switched Light now draw the same 2,494 near meshes in the regression scenario. | [#2720](https://github.com/kevinrhaas/chicago/pull/2720) |

The 1933 street release passed five walks in both phone and desktop profiles. A separate desktop run also passed the named streets with the newer keyboard controls. The live build matched all 20 checked runtime, terrain, and context files. The road widths and unsurveyed grades remain first-pass reconstructions. [Street release and evidence](https://github.com/kevinrhaas/chicago/pull/2742)

## Held for review

**1893 fairgrounds Jaunt.** *A Day at the Columbian Exposition* opens with a written welcome and a flight over the Midway. Ten stops with historical sources lead from the Ferris Wheel site to the 57th Street shops. The same grade 6.5 telling appears at the default reading setting and the 11–13 setting. The published phone and desktop checks verified the route and ending. Headless desktop rendering dropped the cold opening frames. A separate controller probe verified the flight path and landing. All four local repository partitions were covered. The resident synthesis and sparse Git fixtures passed on isolated replays. The application PR targets `dev` and is held as a draft for owner review. [Jaunt PR #2756](https://github.com/kevinrhaas/chicago/pull/2756) · [T-4053](https://github.com/kevinrhaas/chicago-tickets/blob/main/T-4000-4249/T-4053-1893-columbian-exposition-fairgrounds-jaunt.md)

**1933 fairgrounds Jaunt.** *A Century of Progress* opens with a written welcome and a flight to the Field Museum. Ten stops with historical sources lead across Northerly Island and south along the lakefront to Oakwood. The same grades 6–8 telling is available at the default reading setting and the 11–13 setting. The published desktop and phone runs verified all ten dry stops and the written ending. Cold headless playback on desktop skipped intermediate flyover frames. A separate controller test verified the flight path and landing. All four local repository check parts completed. The human rounds and clothing drape checks passed on isolated replays. The application PR targets `dev` as a held draft. [Jaunt PR #2770](https://github.com/kevinrhaas/chicago/pull/2770) · [T-4054](https://github.com/kevinrhaas/chicago-tickets/blob/main/T-4000-4249/T-4054-1933-century-of-progress-fairgrounds-jaunt.md) · [Current Jaunt policy](https://github.com/kevinrhaas/chicago/pull/2739)

## Prepared for the next release

**1933 Prairie Avenue exteriors.** The prepared change reuses Shortall–Gregory, Keith, and the appropriate Glessner shell. The two refreshed masters and web derivatives have identical binary payloads to the existing assets and add only dated scene membership. Sources, scene compilation, Go to and pacing checks passed. Apply the complete patch, run the ordinary publisher, verify the shared textures and offline pack, then run all native parts and the phone and desktop house walks. [T-4044](https://github.com/kevinrhaas/chicago-tickets/blob/main/T-4000-4249/T-4044-1933-prairie-avenue-context-reuse-three-dated-ex.md)

**1893 downtown.** The separate district has 14 mapped streets, 64 dry sections, five river slips, a documented Auditorium reconstruction, and a two-way South Side Elevated connection to the fair. Both device profiles made the round trip in the earlier candidate. Continue after the prairie-house release, using the authored Downtown patch and the included derivation recipe. Measure a fresh ordinary site on the real combined tree, verify offline and browser navigation again, and complete the aligned native gate, including Part 4. The recovery files include three whitespace-only garden packaging options if the measured site needs room. [T-4043](https://github.com/kevinrhaas/chicago-tickets/blob/main/T-4000-4249/T-4043-1893-chicago-walk-downtown-and-travel-between-co.md)

## Recovery and release

The two held Jaunt PRs share generated Sources and manifest files. Once either Jaunt merges, bring the other up to the new `dev` base and regenerate those files before rerunning its checks.

The recovery files hold the ordered Jaunt patches, the complete Prairie Avenue patch, the Downtown authored patch and derivation instructions, and the relevant browser and validation receipts. Apply each patch first to its recorded baseline, verify the tree hash, then bring it forward to current `dev`. Keep the two fairs’ map control, shorelines, grades, and place sources distinct. Reuse the earlier years’ renderer and assets where the date and setting support them. [Recovery files](https://github.com/kevinrhaas/chicago-evidence/tree/main/evidence/world-fairs-2026-12-07) · [Terrain workflow](README.md)

Use a topic branch and a PR targeting `dev` for each release. After the normal merge, verify the actual official preview and let the ticket board settle from the merged PR. Both fair Jaunts are held for review. The Prairie Avenue exteriors and 1893 Downtown candidates still need their own application PRs.
