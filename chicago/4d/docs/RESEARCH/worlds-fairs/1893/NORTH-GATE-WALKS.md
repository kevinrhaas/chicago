# Three walks inside the north boundary (T-4492)

The [Union News Company plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) shows 56th Street, its entrance, the short pier and the 57th Street crossing between two bodies of water. See pixels (2970, 270) to (4100, 1030) on the 5,949 × 4,338 sheet. The [registration](NORTH.md#reading-the-plan) has 7.31 m RMS error. The board fence and admissions equipment follow the [edge study](EDGES.md#the-entrances), including the [Official Directory](https://archive.org/details/officialdirector00worl/page/170/mode/2up), pp. 170–171, and Higinbotham’s [Report](https://archive.org/details/reportofpresiden00worluoft/page/357/mode/1up), Appendix D, p. 357. The exact walks below are reconstructions.

## From Cornell Avenue

[North 2](../../../../data/traces/fairgrounds/1893/north-walks.json) formerly crossed the boards at the very corner of Stony Island Avenue. The sheet shows no entrance there. The modeled Cornell gate sits west of the map’s 56th Street entrance building to clear the elevated railway. The walk starts just inside the first turnstile lane at E 4229.60, N −10403.35. Its standing point is tied to the adjacent west end wall. The booths on the street side lie beyond the terrain’s northern limit at N −10400.

At E 4229.60, N −10405.25 turn east for the north walk between the fence and the entrance building, or west for Stony Island. The latter arm now belongs to North 1 and retains its original turn south at E 4196.03.

## Around the pond

The plan leaves space west of the pond under the Intramural. In the registered terrain the shore touches the fence, and following the old walk would put a visitor on the street outside. North 1 turns east inside the 57th Street gate and shares the existing crossing with North 5. It skirts the pond on the side facing South Dakota, Washington and Colorado, then turns back under the railway above California. The old line resumes at E 4192.94, N −10792.14. The choice of bank is a liberty. No additional admission gate or bridge is inferred.

The 6 m macadam walk narrows on the crossing. The paving clips back 1.25 m from the mapped water, leaving room for the visitor at the narrowest point. The bank slope and water mask are unchanged. At the pond shoulder (E 4195, N −10595) a 2 m paving triangle cut 2 cm below grade in the phone view. The paving now samples the tight bank at 1 m intervals. The route test checks that the rendered surface clears that crest.

## Toward the pier

North 63 still joins the north walk at E 4519.43, N −10402.94 and reaches E 4696.92, N −10402.32 by the shore. It stays south of the boards and crosses the lakeshore walk on the grounds side. The 5 m gravel ribbon clips back 2.5 m from the lake. This is the land approach only. The pier and its admission equipment remain unresolved.

## Repeat the checks

Rebuild with `python3 tools/build_fair_context_1893.py`, then run `node tools/test_fair_routes_1893.mjs --json` for the complete lines in both directions and the standing point at Cornell. Run `node tools/test_edges_1893.mjs` to check the fence and gate lanes at both detail levels.
