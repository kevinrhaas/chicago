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
face range, bounds, materials and stable evidence hash. MatterPak groups are capture
chunks, not objects: a review or import wizard must use that evidence to propose and
confirm semantic items such as chairs, displays or captured people. Approved splits,
removals, repairs, moves, texture treatment and walking clearances belong in the
versioned package cleanup recipe so a re-import can reproduce them.

Run a reviewed cleanup as part of the same headless import:

```bash
python3 tools/places/import_matterpak.py Wine_Store_MatterPak.zip \
  --output /tmp/wine-store-reviewed --slug wine-store --title 'Wine Store' \
  --spawn 1.1 -1.7 270 --recipe places/packages/wine-store/cleanup-recipe.json \
  --ktx-quality 128 --meshopt --split-desktop
```

The recipe's regions select faces in scan-local east, north and height in metres.
An edit can split and keep those faces, move them, smooth them within a measured
limit, remove them or replace them with models textured from the original atlas.
Keep and repair operations preserve the source UVs. Replacement surfaces name a
source material, texture rectangle and projection plane. An optional catalog
entry follows the separated object into both browser models.

Imports check the archive hash, reject overlapping or empty selections, and
regenerate the collision grid from the edited geometry. Named route stops must
be reachable from the entry through clear floor cells. A build that misses a
stop fails before publication. Leave the build private while reviewing it and
enter the source permission through the existing publishing flow.

An import wizard can run these two commands in a background worker. The browser
can show the scan and collect review decisions. Blender, mesh compression and
texture encoding run in the worker and return the preview and saved recipe.
