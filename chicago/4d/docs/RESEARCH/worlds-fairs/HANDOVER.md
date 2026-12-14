# Chicago 4D World’s Fairs handover

December 13, 2026

Keep the next passes on the fairgrounds. Use each fair’s ten-stop Jaunt to check the view from a visitor’s position before adding more buildings. The surrounding city can wait.

## Where to start

**1893 · Administration Building (T-4110)**

[Enter Jackson Park](https://dev.chicago.polecat.live/4d/dev/1893/) facing the gilded dome. The arrival point has stayed on the west bank of the Grand Basin. The Jaunt still faces east across the water here, so turn around to see the building. The 1893 Union News plan locates the four pavilions. The official guide supplies the 250-foot height and an illustration. The model simplifies the ornament and omits the interior, flags and sculptural groups. [Trace, sources and reproduction steps](1893/ADMINISTRATION-BUILDING.md)

**1933 · Hall of Science (T-4111)**

[Enter the Century of Progress](https://dev.chicago.polecat.live/4d/dev/1933/) in the same open court used by the Hall of Science Jaunt stop. Look southwest for the carillon tower, then turn east toward the lagoon between the wings. The former lagoon-bank arrival remains a separate destination. The April Sanborn plan supplies the footprint. The guide gives the tower’s overall height of 176 feet. Sanborn also prints 125 feet near the tower. Which level this mark refers to remains uncertain. The exterior has approximate finishes and no interior passage. [Plan, elevations and sources](1933/HALL-OF-SCIENCE.md)

For the next pass, check the sightlines along the Grand Basin in 1893 and across the lagoon from the Hall in 1933. Register the features on the opposite banks against their own period maps. Keep the shores and approaches walkable. Recheck both arrivals and all ten stops per fair on desktop and Light phone after changing footprints.

## Live on dev

Both fair doors and the launcher were verified on the official dev site. The four established years display **OPEN**. The two fairs display **IN DEVELOPMENT** and use the same tile size as the other years. [Launcher](https://dev.chicago.polecat.live/4d/dev/) · [1893](https://dev.chicago.polecat.live/4d/dev/1893/) · [1933](https://dev.chicago.polecat.live/4d/dev/1933/) · [Launcher PR #2737](https://github.com/kevinrhaas/chicago/pull/2737)

| Work | What landed | Merged PRs |
| --- | --- | --- |
| 1893 Columbian Exposition | Eight reproducible dated map traces, Jackson Park and Midway terrain, four basins, Wooded Island, 27 surrounding routes and 13 storefront bays near the 57th Street gate. | [#2716](https://github.com/kevinrhaas/chicago/pull/2716) · [#2728](https://github.com/kevinrhaas/chicago/pull/2728) · [#2731](https://github.com/kevinrhaas/chicago/pull/2731) |
| 1933 Century of Progress | Registered April Sanborn maps, Burnham Park and Northerly Island terrain, and 40 period-mapped routes with 235 dry street sections. The context reuses 19 date-checked Prairie Avenue alignments from 1904. | [#2729](https://github.com/kevinrhaas/chicago/pull/2729) · [#2730](https://github.com/kevinrhaas/chicago/pull/2730) · [#2742](https://github.com/kevinrhaas/chicago/pull/2742) |
| 1871 touch Light | Cold and switched Light now draw the same 2,494 near meshes in the regression scenario. | [#2720](https://github.com/kevinrhaas/chicago/pull/2720) |

The 1933 street release passed five walks in both phone and desktop profiles. A separate desktop run also passed the named streets with the newer keyboard controls. The live build matched all 20 checked runtime, terrain, and context files. The road widths and unsurveyed grades remain first-pass reconstructions. [Street release and evidence](https://github.com/kevinrhaas/chicago/pull/2742)

**1893 fairgrounds Jaunt.** *A Day at the Columbian Exposition* opens with a written welcome and a flight over the Midway. Ten stops with historical sources lead from the Ferris Wheel site to the 57th Street shops. The same grade 6.5 telling appears at the default reading setting and the 11–13 setting. The published phone and desktop checks verified the route and ending. Headless desktop rendering dropped the cold opening frames. A separate controller probe verified the flight path and landing. All four local repository partitions were covered. The resident synthesis and sparse Git fixtures passed on isolated replays. [Jaunt PR #2756](https://github.com/kevinrhaas/chicago/pull/2756) · [T-4053](https://github.com/kevinrhaas/chicago-tickets/blob/main/T-4000-4249/T-4053-1893-columbian-exposition-fairgrounds-jaunt.md)

**1933 fairgrounds Jaunt.** *A Century of Progress* opens with a written welcome and a flight to the Field Museum. Ten stops with historical sources lead across Northerly Island and south along the lakefront to Oakwood. The same grades 6–8 telling is available at the default reading setting and the 11–13 setting. The published desktop and phone runs verified all ten dry stops and the written ending. Cold headless playback on desktop skipped intermediate flyover frames. A separate controller test verified the flight path and landing. All four local repository check parts completed. The human rounds and clothing drape checks passed on isolated replays. [Jaunt PR #2770](https://github.com/kevinrhaas/chicago/pull/2770) · [T-4054](https://github.com/kevinrhaas/chicago-tickets/blob/main/T-4000-4249/T-4054-1933-century-of-progress-fairgrounds-jaunt.md) · [Current Jaunt policy](https://github.com/kevinrhaas/chicago/pull/2739)

**1933 Prairie Avenue exteriors.** Three existing exteriors supply the surrounding fair context. Published desktop and phone checks verified all three 1933 houses and their dry approaches. The 1904 entry served both original Glessner assets. The local visual check reached the runner’s memory limit during boot. [PR #2775](https://github.com/kevinrhaas/chicago/pull/2775)

**1893 downtown.** The district adds 14 mapped streets, 64 dry sections, five river slips, the Auditorium reconstruction, and a two-way South Side Elevated connection to the fair. Published desktop and phone checks completed the round trip with dry arrivals at both ends. The district merged into `dev` on December 10. [PR #2777](https://github.com/kevinrhaas/chicago/pull/2777) · [T-4043](https://github.com/kevinrhaas/chicago-tickets/blob/main/T-4000-4249/T-4043-1893-chicago-walk-downtown-and-travel-between-co.md)

## Recovery and release

The December 7 recovery files predate both fair buildings. They hold the ordered Jaunt patches, the complete Prairie Avenue patch, the Downtown authored patch and derivation instructions, and the relevant browser and validation receipts. Use current `dev` for new work. The archived patches are for recovery only. Keep the two fairs’ map control, shorelines, grades, and place sources distinct. Reuse the earlier years’ renderer and assets where the date and setting support them. [Recovery files](https://github.com/kevinrhaas/chicago-evidence/tree/main/evidence/world-fairs-2026-12-07) · [Terrain workflow](README.md)

Use a topic branch and a PR targeting `dev` for each release. After the normal merge, verify the actual official preview and let the ticket board settle from the merged PR.
