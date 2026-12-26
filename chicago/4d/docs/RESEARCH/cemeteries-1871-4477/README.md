# The Couch tomb and the two burial grounds on 8 October 1871

T-4477 · Recheck of the December 18 view and the later T-4194 additions.

The [December 18 view](https://raw.githubusercontent.com/kevinrhaas/chicago-evidence/3d1e51db4d72167f78b45ba7f79ffd7b87e57df3/evidence/1871-missing-places-2026-12-18/T-4194/after_couch_tomb.jpg) faces away from the surviving City grave sample. Turning southwest reveals the mounds. The open space around the tomb has another cause. Before this pass the closest context tree stood 68.30 m from its centre, and the nearest modelled City grave patch began 78.69 m away. The recorded undergrowth was missing.

**2026-12-26.** North Clark Street went back to its own line and the mapped parcel's west edge moved east with it, so the grave sample, the dead-house and five oak groups now stand 82 m further east (`L-1871-north-clark-cemetery-front-4168`). The figures below are the ones `check.py` prints today. The pictures in this folder were taken before the move.

## What was on the ground

**City Cemetery, north of North Avenue.** Colbert and Chamberlin, [*Chicago and the Great Conflagration*](https://archive.org/details/chicagogreatconf1871colb) (1871), pp. 139–140, say the 1869 park extension included the old cemetery. The authors call it “practically vacated since 1866” but immediately add that some bodies remained and that improvements were in progress in September 1871. On pp. 265–266 they describe the refugees' surroundings on 9 October. Many bodies had been removed. Some old headstones lay scattered and others still stood with their mounds among “the thick undergrowth of grass and small oak trees.” That describes vegetation present before the fire. Burnt headboards and damaged vaults belong to the following day's fire, outside this scene.

The Chicago Park District locates the Couch vault. Neither its account nor the modern photographs establish the position of an 1871 path, nearby graves or a bare apron. The old ground retains grass in `street-surfaces-1871.js`. The plan for the improved middle of Lincoln Park does not justify carrying its drives south to the tomb. Groundwork was underway, but no local evidence read here fixes an exposed-soil patch, track, gravel width or work boundary by the vault. No paths, soil cuts, trees on graves or markers were inferred from the modern park.

The change adds 60 small oaks in 15 irregular groups north and east of the grave sample. The positions are **reconstructed** within Mitchell's mapped parcels. The nearest trunk is 6.50 m from the railing and the nearest to the grave sample clears its edge by 8.25 m. The witness account gives the genus. White oak supplies a modelling habit. Number, groupings, sizes and precise species remain uncertain (`L-1871-city-cemetery-oaks-4477`). Grass height and local soil texture remain unresolved.

**Catholic Cemetery, east of Dearborn and south of North Avenue.** Pinkerton's [recollection of summer 1857](https://archive.org/details/criminalreminisc00pinkrich), pp. 74–75, 80, 84–85, describes sandy ground, crosses, a gravelled walk, mounds and clumps of arborvitae. His shoreline scrub oak and willow description predates this scene by fourteen years. The [1845 plat description](https://hiddentruths.northwestern.edu/cath_cem_main.html) leaves the later addition south of Burton Place unresolved. The sample by Dearborn retains four gravelled walks, 14 arborvitae and seven empty family lots. Projected lot positions, empty lots, the entrance path and board fence remain reconstructions. The later disposition of the vault, gateway, shore vegetation and individual graves is unknown.

[Calvary opened in 1860](https://hiddentruths.northwestern.edu/factors/rural/calvary.html). The 1866 ordinance prohibited further burials in both grounds. The [three Tribune reports reproduced by Bannos](https://hiddentruths.northwestern.edu/catholic_cem/disinterments.html) distinguish the two sites. On 8 December 1872 residential subdivision of the Catholic holding was prospective. On 3 August 1873 the Bishop's proposed lots occupy the first paragraph. The exhumation count in the next paragraph concerns **City Cemetery**, including Potter's Field. On 15 August 1876 the paper describes removals on the Catholic ground for building lots. The card now says “by August 1876” and leaves the start and end dates open.

## Extent and visibility

| Scene geometry | Plan envelope | Sample rectangle | Mounds | Markers |
|---|---:|---:|---:|---:|
| Old City Cemetery | 195,685 m² | 62 × 78 m | 167 | 96 headstones and 58 pine boards |
| Catholic Cemetery | 69,043 m² | 42 × 64 m | 255 | 226, including 126 crosses |

The rectangles have areas equivalent to 2.47% and 3.89% of the respective model envelopes. Those ratios describe model coverage only. The City rectangle and every mound and marker centre in it are inside the mapped boundary. The Catholic envelope follows the model shore and omits the hospital corner. Its 6.90 hectares fall short of a literal thirty acres (12.14 hectares) in the 1872 account. That discrepancy needs a shoreline and property-boundary check. Neither percentage measures historical vacancy or warrants multiplying either sample into a citywide burial count.

Run `python3 docs/RESEARCH/cemeteries-1871-4477/check.py` from `chicago/4d`. It checks the marker counts, parcel containment, clearance and field of view. At the T-4194 `couch-tomb` stand, the eye is at local (578, 2912), 9 m above grade, facing (549, 2933) at 3 m. With a 62° vertical field, the City grave rectangle up to 6 m above grade falls entirely left of the frame, by at least 37.61 m at 1280 × 800 and 38.53 m at 390 × 780.

In the [original Catholic Cemetery view](https://raw.githubusercontent.com/kevinrhaas/chicago-evidence/3d1e51db4d72167f78b45ba7f79ffd7b87e57df3/evidence/1871-missing-places-2026-12-18/T-4194/after_catholic_cemetery.jpg), the camera is at (600, 2230), 110 m above grade, looking toward (760, 2520). The whole current sample fits in a 141 × 62 pixel box on a 1280 × 800 screen, near the left of centre. At a depth of 300 m a metre spans about 2.2 pixels before foreshortening. The later gravel and arborvitae help identify the sample at ground level. Most of the land outside it has no modelled markers at any distance.

* The two samples are structure meshes. Full draws their pieces in view. On Light, `sub-pixel.js` can omit a piece when its bounding sphere projects to a radius of at most one pixel. A 0.5 m radius at 780 pixels high and a 62° vertical field reaches that threshold at about 325 m to the near side. It cannot explain absent graves in a close view of the tomb.
* Named-ground trees in `street-trees.js` have no distance cutoff on Full. On Light the cutoff is 150 m per metre of stem height. For a 3 m oak that is 450 m. The two generic context trees within the inspected area remain unchanged.
* On Light, `landmarks.js` keeps ground cells for 500 m at street level and low landmark cells for 900 m, measured horizontally to the nearest cell edge. For each metre above world height 20 m these reaches increase by 6 and 20 m respectively. The ground and railings lie within those reaches at the local stands.

Sources in the data catalogue include `colbert_chamberlin_1871_great_conflagration`, `mitchell_1870_chicago_map`, `chicago_park_district_couch_tomb`, `pinkerton_1878_criminal_reminiscences` and `northwestern_hidden_truths_catholic_cemetery`. The linked newspaper reproductions and plat description were read for facts only.

## Local comparisons

October 8 foliage, 1280 × 800 Full and 390 × 780 Light. Each eye and aim lists east, north and height above grade in metres. Light uses 70° except for the two repeat views at 62°. The comparisons used the site structure meshes, rails, walks and tree renderer on a level neutral ground plane. They isolate visibility and spacing. Surrounding blocks, terrain finish and the full city lighting are outside this check.

| Stand | Eye | Aim | Full vertical field |
|---|---|---|---:|
| Couch repeat | 578,2912,9 | 549,2933,3 | 62° |
| Couch at grade | 557.4,2950,1.7 | 549.2,2933.2,2.3 | 49° |
| Couch above | 548,2998,45 | 550,2926,0 | 52° |
| City at grade | 475.5,2868.2,1.7 | 480,2820,0.4 | 52° |
| City above | 515,3045,145 | 508,2870,0 | 58° |
| Catholic repeat | 600,2230,110 | 760,2520,0 | 62° |
| Catholic at grade | 710.5,2467.7,1.7 | 710.5,2500,1.4 | 54° |
| Catholic above | 723,2574,82 | 714,2498,0 | 54° |

At the five City stands before and after, both sizes show the same mound spacing. Oaks flank the vault entrance in the low view. A nearer clump overlaps part of its rail in the repeat view. The overhead views still have open stretches between groups. Neither renderer distance-culled any of the 60 added trees at those stands. In the three unchanged Catholic views both sizes show the walk between rows of plots, easiest to read at grade. No Catholic trees were distance-culled there. In the Catholic repeat view Light omits 40 of the 60 **distant City** oaks. This cannot account for the open Catholic ground.

## Desktop and phone views

The comparisons load the published WebGL models with Meshopt and the KTX2 texture loader. Each before and after pair holds the camera, October foliage, ground and light fixed. Only the 60 reconstructed City oaks change. The Catholic Cemetery has no geometry change. Each view there shows the unchanged grave sample with the revised City planting active in the distance.

| City Cemetery | Desktop before | Desktop after | Phone before | Phone after |
| --- | --- | --- | --- | --- |
| Couch repeat | [Full before](full-pr3036-before.jpg) | [Full after](full-pr3036-after.jpg) | [Light before](light-pr3036-before.jpg) | [Light after](light-pr3036-after.jpg) |
| Couch at grade | [Full before](full-couch-before.jpg) | [Full after](full-couch-after.jpg) | [Light before](light-couch-before.jpg) | [Light after](light-couch-after.jpg) |
| Couch above | [Full before](full-couch-high-before.jpg) | [Full after](full-couch-high-after.jpg) | [Light before](light-couch-high-before.jpg) | [Light after](light-couch-high-after.jpg) |
| City at grade | [Full before](full-city-before.jpg) | [Full after](full-city-after.jpg) | [Light before](light-city-before.jpg) | [Light after](light-city-after.jpg) |
| City above | [Full before](full-city-high-before.jpg) | [Full after](full-city-high-after.jpg) | [Light before](light-city-high-before.jpg) | [Light after](light-city-high-after.jpg) |

| Catholic Cemetery | Desktop | Phone |
| --- | --- | --- |
| Catholic repeat | [Full check](full-catholic-pr3036-check.jpg) | [Light check](light-catholic-pr3036-check.jpg) |
| Catholic at grade | [Full check](full-catholic-check.jpg) | [Light check](light-catholic-check.jpg) |
| Catholic above | [Full check](full-catholic-high-check.jpg) | [Light check](light-catholic-high-check.jpg) |

The City ground-level pair on a phone is pixel-identical. At this stand the added trees appear at the left edge of the desktop frame, ending at pixel 343. The narrower phone view begins near desktop pixel 353. The distance test retains all sixty oaks here. The Couch views show them in both formats.

The phone excludes eight distant City oaks at Catholic ground level and one in the overhead view. From high above the City graves or the Couch tomb it excludes one of the forty distant Catholic trees. All local trees stay inside the distance limits at each site.

The diagnostic compares oak positions with the railing, checks the two grave samples against their parcels and projects the samples into the repeat views. Run it from `chicago/4d`.

```sh
python3 docs/RESEARCH/cemeteries-1871-4477/check.py
python3 tools/lay_1871_street_furniture.py --check
```
