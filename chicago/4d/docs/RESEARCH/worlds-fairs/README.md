# Terrain-first construction for the world’s fair scenes

This is source-input work for T-4029. It does not load a new runtime location or add assets to the public launcher.

## The useful order from 1871

1. **Establish the period map and registration first.** 1871’s `data/context/1871/plan.json` records its map control and checked residuals. Preserve raw readings in pixel space, use the shared local datum, record named control and independent checkpoints. Where modern centerlines survive, 1871 admits them only after period corroboration. Do not drag the modern shoreline, rails, grade or later street names backward.
2. **Set the dated ground, water, streets and exclusions before massing.** The 1871 emitter generates both geometry and height data from one recipe. Carry separate land, water, rail yards, open grounds and park exclusions. Treat bridges and decks as their own dated structures, and test dry access and spawn on the same surface the walker sees. Historical grades need a source and a documented vertical conversion; if a test block uses provisional flat grade, say so.
3. **Build up by block, not with generic scattering.** Use period blocks/lots, the local building mix, street-facing entrances and realistic setbacks. Use seeded templates with stable IDs for ordinary context; let source-backed landmarks override template placement. Do not invent named businesses or silently present inferred massing as mapped buildings. Check facade edges against sidewalks, open spaces, tracks and water.
4. **Set budgets before filling the district.** Use shared/distant instances and simpler distant shapes. Measure the same stands on cold and switched Light / Balanced / Full, including phone and desktop. Keep the existing Light ceiling and make over-budget areas cheaper rather than lowering test rigor. Check a real walk for memory, window dressing, approach/collision, and landmark retention. Do not copy the 1871-specific higher ceilings.

Reference implementations: [1871’s plan](../../../data/context/1871/plan.json), [deterministic emitter](../../../generators/city_1871_emit.py), [geography and walk checks](../../../tools/check_city_1871.py), [browser smoke](../../../tools/smoke_city_1871.mjs), and [tier budget measurements](../../measurements/t-3971-1871-detail-ceilings.md). Reuse the contracts, not its historical inputs, city extent or hardcoded generator.

## Independent delivery pieces

- 1893: map input → Jackson Park / Midway terrain → compact surrounding streets → separate walkable downtown. Start downtown between the river south bank and Congress, from Dearborn toward the historical lake edge. Preserve a simple connection on the overview, not a fully modeled strip. Confirm rail route and period dates before showing service. [1890s city and fair map collection](https://www.lib.uchicago.edu/e/collections/maps/chi1890/home.html).
- 1933: segmented April Sanborn alignment and completed-season cross-check → lakefront terrain → a few surrounding blocks along the approach edges. [1933 Sanborn](https://www.loc.gov/item/sanborn01790_190/). Do not add a separate full downtown district to this first pass.
- Each independently useful piece gets its own dev PR and expected-head gate evidence. The 1893 core needs a separate location-aware terrain path: the current 1904 Prairie Avenue epoch covers the date but not this place. Do not mutate that epoch or activate a placeholder scene.
