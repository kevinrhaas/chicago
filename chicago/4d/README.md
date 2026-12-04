# 4D Chicago

A historically-grounded, walkable reconstruction of downtown Chicago — architected across
time. The first rendered scene is **summer 1835** (`1835-07-01`).

**This is a research dataset with renderers attached.** The durable artifact is the
georeferenced land and structure data with per-attribute source provenance. The three.js
walkthrough is the first renderer; the data is designed to outlive it.

## Why "4D"

The spine of the project is **the land**, versioned through time: elevation, hydrology,
shoreline, the sandbar and the harbor cut, and later the fill and grade-raising that buried
the original ground. Structures carry existence ranges and dated phases on top of it. A
*scene* — `data/scenes/1835.json` — picks a date, and everything else resolves to it.

That means 1830, 1833, or 1848 are new scene files plus a terrain epoch, not a rewrite.

## The confidence model

Every attribute carries its own evidence level, because you routinely know a building's
location precisely while knowing nothing about its roof pitch.

| level | meaning |
|---|---|
| `documented` | a source directly attests this attribute at the scene date (requires a resolving `source_id`) |
| `inferred` | derived from typology, adjacent evidence, or period practice (requires a stated reasoning `note`) |
| `conjectural` | no evidence; filled for visual completeness only |

**Every renderer must implement the confidence view** — a toggle that recolors the scene by
evidence quality: documented renders normally, inferred renders tinted, conjectural renders as
translucent massing. This is not a debug feature. It is what separates this from a themed
environment.

## Layout

```
data/         the project — sources, structures, scenes, terrain epochs, flora, fauna, traces
generators/   Blender (bpy) archetypes; every mesh regenerates from data by command
assets/       baked output (masters + web derivatives), authored hero assets, licenses
renderers/web the three.js walkthrough (no build step, vendored + pinned)
tools/        check.sh (fast gate) · bake.sh (content build) · validate.py · smoke.mjs
docs/         PLAN, PROVENANCE, EPOCHS, LIBERTIES, STATUS, RESEARCH/, research/ dossiers
```

## Working here

```bash
tools/check.sh          # the gate. seconds. no Blender. run before every commit.
tools/bake.sh --help    # the content build. pinned Blender. on demand + nightly.
```

Read **`AGENTS.md`** before doing anything — it is one page and it carries a standing
constraint about Indigenous history that applies to every session.

Published at `site/4d/` (walk app at `walk/?year=1835`).

## MatterPak Places

Scan a MatterPak before making cleanup decisions:

```bash
python3 tools/places/scan_matterpak.py Wine_Store_MatterPak.zip \
  --output wine-store-scan.json
```

The report binds the archive SHA-256 and records every source OBJ group's name,
face range, bounds, materials and stable evidence hash. Use these capture chunks
to review and confirm items such as chairs, displays and captured people. Save
approved splits, removals, repairs and moves in the package cleanup recipe.

When reviewers work on separate zones, compose ordered fragments into one
standalone recipe. Every fragment supplies `version: 1` and the same
`sourceSha256`. It can add `archetypes`, `objects` and `surfaces`. Use
`dropArchetypes`, `dropObjects` or `dropSurfaces` to retire or replace an
existing ID. The composer verifies the source archive and writes a new file.

```bash
python3 tools/places/cleanup_recipe.py --matterpak Wine_Store_MatterPak.zip \
  --base base-cleanup.json --output reviewed-cleanup.json \
  lounge-review.json checkout-review.json rear-review.json
```

Run one headless import for the archive and the complete review. The published
Wine Store recipe can be replayed directly:

```bash
python3 tools/places/import_matterpak.py Wine_Store_MatterPak.zip \
  --output /tmp/wine-store-reviewed --slug wine-store --title 'Wine Store' \
  --spawn 1.1 -1.7 270 --recipe places/packages/wine-store/cleanup-recipe.json \
  --ktx-quality 128 --meshopt --split-desktop
```

The recipe's regions select faces in scan-local east, north and height in metres.
An edit can separate, move, smooth, remove or replace those faces. Keep and
repair operations preserve the source UVs. Define shared sets of parts in
`archetypes`, then fit each instance with a `placement` for position, yaw, scale
and optional texture-slot overrides. Each instance can keep its own ID, name
and description in the browser catalog. A `texture` references an original
atlas material, a projection plane, and either a `min`/`max` UV rectangle or four
`corners` around a skewed crop. `swapAxes` transposes the crop when needed.

Use `surfaces` to fill exposed floors and walls with crops from intact areas of
the scan. A patch supports mirrored `repeat` across its two axes, weighted
swatches and `feather` to blend into the surrounding scan. These patches stay
in the room when a visitor hides an item. With `navigation.dynamicObjects`
enabled, the importer bakes the room's walkable floor and the collision cells
for individual catalog objects.

Imports check the archive hash, reject overlapping or empty selections, and
regenerate the collision grid from the edited geometry. Named route stops must
be reachable from the entry through clear floor cells. A build that misses a
stop fails before publication. Leave the build private while reviewing it and
enter the source permission through the existing publishing flow.

An import wizard can show the scan and collect review decisions in the browser.
A background worker can compose the recipe, run Blender and encode the models
to return a preview and the saved recipe.

### Review a prepared scan

Add `--review-model` to the MatterPak import to prepare a lazily loaded original
scan alongside the reviewed package. Open **Edit place** in the Navigator to
find an object by room or select it in the scene. Keep it as scanned, use its
refined model, move it in local metres, or remove it. Temporarily hiding objects
and comparing with the original scan affect the preview. Choose a tint and a
compatible photographed texture for a prepared floor or wall patch.

The replay applies decisions and moves room by room, then shows the surface
finishes. Export the draft to keep the archive pin, positions and finishes.
Apply it to the source-matched recipe, then bake the approved arrangement. The
importer rebuilds the walking grid and checks the recipe's required stops.

For a bundled review split into committed files, `cleanupReview.delivery` can
be `repository`. The published editor loads the original scan from that exact
Git revision on demand. The visitor model is served with the Places site.

```bash
python3 tools/places/cleanup_recipe.py --matterpak Wine_Store_MatterPak.zip \
  --base reviewed.json --choices places-cleanup-choices.json --output approved.json
```
