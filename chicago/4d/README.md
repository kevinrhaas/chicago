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

### Prepare a new scan

From `chicago/4d`, run the preparation script on the MatterPak ZIP. It needs
Python with Pillow, Blender, and Node. Use a fresh output location for each review.

```bash
python3 tools/places/prepare_place.py Next_Place_MatterPak.zip \
  --output /tmp/places-first-scan --slug next-place --title 'Next Place'
```

The package at `/tmp/places-first-scan/next-place` contains the walkable
scan, its manifest and `scan-report.json`. The report pins the archive SHA-256
and records each OBJ group's face range, bounds, materials and evidence hash.
Review those groups and the view in the browser before assigning object
identities. Physical objects can cross several captured groups. Use the
surveyed bounds to choose what to separate, repair, replace or remove.

Author the scan-specific recipe with the archive hash, reviewed object IDs,
face selection regions, and texture crops. For separate rooms, give each recipe
fragment the same `version: 1` and `sourceSha256`. The preparation command
combines `--recipe` and repeatable `--fragment` inputs in order. Later fragments
can replace an existing ID or retire it with `dropArchetypes`, `dropObjects`,
`dropSurfaces` or `dropSurfaceGroups`.

```bash
python3 tools/places/prepare_place.py Next_Place_MatterPak.zip \
  --output /tmp/places-review --slug next-place --title 'Next Place' \
  --recipe next-place-cleanup.json --fragment next-place-front-room.json
```

The recipe selects faces in local east, north and height in metres. Keep and
repair edits preserve the source UVs. Share part definitions in `archetypes`
and give each instance its own placement, name and description. A texture
references an original atlas material and a projection plane. Use a
`min`/`max` UV rectangle or four `corners` for a skewed crop and `swapAxes`
for a transposed crop.

Use `surfaces` to cover exposed floors or walls with crops from intact scan
areas. Repeat and feather patches to blend them into the scan. Name related
patches in `surfaceGroups` to adjust a finish together. With
`navigation.dynamicObjects` enabled, the importer bakes walkable shell cells
and per-object collision cells. A bake fails if a required walkthrough stop
can no longer be reached from the entry.

After the object cuts, run the fragment report on the reviewed recipe to see
isolated geometry exposed in the shell. Check the photographed piece and its
location before adding a removal region to a new fragment. The report
provides an exact proposed region only when it can replay that selection
against the source mesh.

```bash
python3 tools/places/scan_matterpak.py Next_Place_MatterPak.zip \
  --fragments --recipe /tmp/places-review/next-place/cleanup-recipe.json \
  --output /tmp/next-place-shell-review.json
```

### Review and bake an arrangement

Open **Room views** in the Navigator of the published review. Compare the
original scan, the tidied draft, and a view with the prepared objects cleared.
Click a tagged model or find it by name. Keep its scanned form, refine it, or
remove it. Drag, rotate, snap, and undo with the inspector open. Walk the layout
to check the modeled furniture and the required stops. Use **Saved
arrangements** for drafts in this browser and **Download edit plan** for a portable
copy. The scan checksum, recipe checksum, and patch and object IDs keep plans
associated with the source review.

Replay walks through the cleanup room by room and applies the finishes.
Pass an exported plan to the same preparation script with the exact recipe
and fragments used for review. The script runs Blender, regenerates the floor
grid, validates the package, and saves the inputs beside it.

```bash
python3 tools/places/prepare_place.py Next_Place_MatterPak.zip \
  --output /tmp/places-approved --slug next-place --title 'Next Place' \
  --recipe next-place-cleanup.json --fragment next-place-front-room.json \
  --plan places-cleanup-choices.json
```

### Furnish a Place

Choose **Room views → Furnish**. **Keep existing furniture** opens your current
arrangement. **Start empty** clears editable objects throughout the Place and
keeps floor and wall finishes. **Undo** restores the previous layout. The
**Emptied** view alone just previews the shell.

Browse **Furniture library** by name or category and choose **Add to room**.
The editor looks for clear floor nearby. Drag a piece to reposition it, or
select it to rotate by 15°, enter an exact angle, duplicate it or remove it.
If a piece lands out of view, choose **Edit placement** on its library card
to find the most recently added visible copy.
**Snap to grid** helps with alignment. **Walk this layout** lets you check
the result. **Furniture** lists the original scanned pieces you can restore.

The default library combines five Places models with twelve historical
reconstructions from the Interiors collection. The browser downloads each
historical model from the shared media host when needed. For local use,
`write_places.mjs --private-preview` copies them into the preview. To refresh those
thumbnails from the local models, run
`blender -b -P tools/places/render_furniture_thumbnails.py -- --period`.

Pass a downloaded plan to `prepare_place.py --plan` to bake those instances.
The tool uses `places/furniture/catalog.json` and the same selection of
local Interiors models as the publisher in `tools/places/period_furniture.mjs`.
Use `--furniture-catalog` with an alternate catalog. To build or verify
the shared catalog from its approved photos, run:

```bash
python3 tools/places/build_furniture.py Wine_Store_MatterPak.zip --check
```

Omit `--check` to regenerate the GLBs and manifest. `--recipe` and
`--output` accept another reviewed set of pieces and destination.

Use `--empty` with a reviewed recipe to prepare a room shell without opening
the viewer. Add `--plan` to keep the plan's surface choices. The command clears
shared furniture placements, records the removal plan, and preserves the
reviewed wall, floor and route data.
With `--keep-blend`, the result includes an editable Blender scene where you can
link or import furniture with the original photographs already in place.

```bash
python3 tools/places/prepare_place.py Next_Place_MatterPak.zip \
  --output /tmp/places-cleared --slug next-place --title 'Next Place' \
  --recipe /tmp/places-review/next-place/cleanup-recipe.json \
  --plan places-cleanup-choices.json --empty --keep-blend
```

Publish the package as a private preview while reviewing it. Record the source
permission before public sharing. The preparation script runs without web
credentials and can run as a background import job. The finished package and
its saved inputs can be handed to the existing Places publisher.

For a committed review split into parts, `cleanupReview.delivery` can be
`repository`. The editor loads those parts from the published Git revision
on demand.

### Compare the Wine Store lounge

The installed Wine Store recipe includes the reviewed lounge and shell
repairs. Run preparation against the approved source archive.

```bash
python3 tools/places/prepare_place.py Wine_Store_MatterPak.zip \
  --output /tmp/places-lounge --slug wine-store --title 'Wine Store' \
  --recipe places/packages/wine-store/cleanup-recipe.json \
  --spawn 1.1 -1.7 270 --mobile-texture-size 440 \
  --source-url https://static.matterport.com/misc/matterpak_JUEtVPHg3Ud.zip \
  --license 'Chicago 4D project owner approved public sharing of this sample.' \
  --ktx-quality 128 --meshopt --split-desktop --repository-assets
```

Publish a local preview of the resulting package. With Playwright's Chromium
installed, capture matched views from the loopback site. Supply another camera
JSON file and Places URL to use the same tool for another scan.

```bash
node tools/places/compare_place.mjs \
  --url http://127.0.0.1:8000/4d/places/wine-store/ \
  --views places/recipes/wine-store-lounge-views.json \
  --output /tmp/wine-store-comparison --viewport both --refurnished \
  --package places/packages/wine-store
```

Open the output's `index.html` for the matched views. `captures.json` records the
place checksums and measured camera poses for every frame. `--refurnished`
captures the raw scan, restored room, empty shell, and reference furniture layout.
Run without that flag to compare the raw scan, editing draft, and empty shell.
`--package` supplies the matching local models when previewing an unpublished
Git revision.

### Prepare the Aon Lobby

The Aon Lobby recipe separates two photographed tables and three lounge
chairs and checks four walking stops. Its refurnished view reuses the same
café table and armchairs as the Wine Store.

```bash
python3 tools/places/prepare_place.py matterpak_UoqjwziqrZs-aon-1.zip \
  --output /tmp/places-aon --slug aon-lobby --title 'Aon Lobby' \
  --recipe places/packages/aon-lobby/cleanup-recipe.json \
  --spawn 3.5 -23.5 315 --mobile-texture-size 512 \
  --credit 'Matterport Aon Lobby (Pro3 sample)' \
  --source-url 'https://my.matterport.com/show/?m=UoqjwziqrZs' \
  --license 'Chicago 4D project owner approved sharing this exact uploaded Matterport sample.' \
  --ktx-quality 128 --meshopt --split-desktop --repository-assets
```

With `--repository-assets`, the publisher serves the approved models from the
exact Git revision. The viewer verifies each model's bytes and SHA-256. This
keeps both full-resolution scans within the site publication budget.

Use `places/recipes/aon-lobby-views.json` with the same comparison command to
capture the lobby's four views. If a download wraps the MatterPak inside an
outer archive, pass the inner ZIP containing the mesh, material file and photos.
