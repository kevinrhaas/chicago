# Better Trees refinement: scope and evidence

Owner approval: “Go for it”, 28 November 2026, after completed PR #2414. Related group:
T-3740, T-3833, T-3834 and T-3835. Base b74eeba3570fce60c58e8d862168af399be77fd2.

## Placement and Water Tower

The planter (`tools/lay_1871_street_furniture.py`) checks a 0.9 m clearance envelope against the
renderer’s house-front rules, crossings, corners and furniture. It relocates 807 of 6,693 stems,
drops none, preserves their other fields and leaves street furniture byte-identical. Old planting
has 1,376 stricter violations on 803 stems; the resulting planting has none. A furniture clearance
margin accounts for four additional moves. The refusal self-test breaks five separate cases.
The handoff regression tree.01162 moves 1.2 m from (292.07, 811.43) to (293.27, 811.44), out of
the steps of context1871_core_0071_016_n_02; its ID remains and is not withdrawn.

The bounded Water Tower review area is 1050–1190 E, 1060–1220 N. Five stems had entrance/post
violations: tree.00216, tree.04351, tree.04355, tree.04357 and tree.04365. No context stem lies
inside 1065–1170 E, 1080–1210 N. No context tree or building changes. The original three nearby
context pairs under 2 m remain; no new close pair or street/context pair is introduced. These
are trunk/envelope checks, not proof that crowns clear every roof.

Existing reference images were read, with their date limits kept distinct:

| Source | Date and use | Limit |
| --- | --- | --- |
| chm_kurz_1866_chicago_water_works_lithograph | Kurz’s intended 1866 waterworks setting: open approaches and young planting west of the tower | An intended view, not a survey of planted stems |
| loc_stereo_1s12375_water_tower | October–December 1871, roofless pumping works after the fire | Burnt-tree absence cannot establish pre-fire absence |
| chm_ichi_05902_water_tower_1890 | ca1890 grounds and paths | Nineteen years later; no exact 1871 planting claim |

The public-domain Kurz image was read from https://greatchicagofire.org/landmarks/water-tower/ .
This is a cross-check, not a new asset or photographic match. Existing grades, source cards and
structure photo gates remain. No planting is deleted on the basis of a post-fire or later image.

## Shape, season and motion

Existing species skeletons, size bands and planting plans govern the models. Full’s three close
sprays vary in pitch and depth; collars and uneven bole roots use the same tube faces. Shared ring
UVs keep bark from restarting at each segment. Fixed bud ranks and random streams keep surviving
sprays in place. The canonical summer palette fixes the seed for recoloured trees, so their
supporting limbs stay the same through spring, summer and fall.

`tree-phenology.js` supplies bounded smooth viewing curves by species group and existing variant.
These are declared approximations, not climate observations. The sun’s displayed date reaches
woods, street trees and yards, including dated jaunt stops. Yard plants retain their own seasonal
crown/bloom rules, evergreens keep foliage and winter stays bare. Separate spring flower suppression
prevents maturing leaf colour from reintroducing July flowers. Rebuilds retain the existing
coalesced, snapshot-owned forest lifetime.

Leaf flutter shares one uniform and deformation in colour and both shadow passes. Light switches
it off, including after a detail change. Non-fading tiers retain a 3 m distance dead band; Full
already had dissolves, which this pass does not claim to introduce.

## Verification status

Targeted tests cover dated crown monotonicity and bounded day changes, species/variant differences,
stable surviving vertices and instanced wood, evergreen/spring contracts, actual non-fading tier
boundaries with unchanged batches, shadow deformation equality, existing rebuild/fire handoff and
planter refusal cases. Full Native and published release qualification are recorded with the PR and its source-bound evidence.

Fixed-camera galleries compare the same species, seeds, sizes, camera and light. Published Water
Tower views cover all four seasons at 1280×800 and 390×780. The gallery is a model diagnostic;
its timings cannot qualify hardware performance. Only unchanged stock performance/memory policy
qualifies the final source. No gate, cap, density or CPU alias is relaxed for this group.
