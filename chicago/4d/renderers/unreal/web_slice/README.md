# Web slice → Unreal

The native preview one directory up (`../build_mac.py`) imports the committed
Blender GLBs: terrain and structures. Everything else a visitor sees in the web
renderer (streets, plank walks, fences, yards, gardens, signs, trees, flora,
boats, people, horses and carriages) is drawn by the browser at load and has
never had a portable form. This directory gives it one, following
[GLB-CONTRACT § Layers drawn at load](../../../docs/GLB-CONTRACT.md): the code that
draws a layer is the code that exports it.

1. **`export_web_slice.mjs`** opens the web renderer in Playwright Chromium, enters
   the town as a visitor does, waits for it to settle, saves the web still
   (`web.jpg`) and walks the live THREE scene. Every visible mesh, instanced mesh,
   batched mesh and skinned figure is baked to world space, cropped to a square
   slice by triangle centroid, merged per material and written as one GLB per
   top-level layer, with `export.json` (source version, year, slice, camera pose,
   sun, per-layer counts, and what glTF could not carry). Textures are read back
   through the page's own renderer, so compressed and released images come out
   as the pixels a visitor sees. The ground, which the web colours in its shader,
   is baked from straight above into one texture over the slice (colour divided
   by the light a white ground receives, so the sun is not baked in).
2. **`import_web_slice.py`** (editor commandlet) imports every GLB with Interchange
   into a new level at the origin, then places the sun, sky, haze and a camera at
   the web still's pose. It fails when a picture of a GLB did not come in, which
   Interchange only logs.
3. **`materials.py`** (a second commandlet pass) re-parents every imported glTF
   material instance onto `M_WebSlice_*` masters that keep Interchange's parameter
   names but multiply in the vertex colour, which Interchange's own glTF materials
   ignore and the web town is largely coloured by. Streets, walks, curbs and flat
   brick, stone and slate also take a committed PBR set as detail, by ratio, so each
   keeps the web's colour; leaves are lit through; which name is which surface is in
   **`slice_rules.py`**. **`check_materials.py`** checks every node, pin and parameter
   of those graphs in a `-nullrhi` commandlet that makes no material.
   **`dress_slice.py`** sets the sun and exposure from the sun's height at the scene's
   hour, hides the paving strips **`seams.py`** finds doubled at crossings, and hides the
   bare sheet left of the web's shader-drawn litter at a tree's foot.
4. **`make_shot.py`** builds a one-frame level sequence and Movie Render Queue config
   for each camera; `run_slice.py` renders them in `-game` mode to `unreal.png`
   (MRQ waits for shaders and texture streaming; the editor window is never opened).
   **`capture_views.mjs`** takes the web's stills at named scene anchors and records
   each camera in `views.json`, which `--views` hands to the shots.
5. **Figures (T-3909).** The exporter also writes each near figure the web draws as
   its own skinned GLB (`figures/`, listed in `figures.json` with its world
   placement). The web layers procedural gait, hands and arms over its clips, so
   the exporter records every bone of every near figure for four seconds of the
   live town and adds that as a `recorded` clip beside `idle` and `walk`. Every
   garment of a figure is rebound at the pose it holds at export, so Unreal's one
   skeleton per figure has one reference pose (the web binds hair cards and
   garments in different spaces). **`import_figures.py`** imports them as skeletal
   meshes and stands a looping SkeletalMeshActor where the web stands each figure.
6. **`run_slice.py`** runs 2 to 5 against a blueprint-only project (no Xcode build);
   **`build_slice_app.py`** packages the slice as a walkable Mac app with the native
   walker, and **`build_latest_app.py`** does the whole run from the newest green dev commit
   ([how](../../../docs/unreal/BUILD-AND-RELEASE.md)); **`check_walk_route.py`** and
   **`walk_slice_app.py`** check and then walk, time and film the named routes in `routes/`;
   **`compose_pair.py`** puts the web still and the Unreal frame side by side.

**Nanite** draws the building masters (`import_masters.py`). Two things each made it draw
coarse, torn meshes, and both are put right:
- *The still was taken before Nanite had loaded any detail.* It takes in its pages once per
  engine frame, and the render queue's 90 render warm-ups all fall in one; the 90 engine
  warm-ups are not drawn unless `render_warm_up_frames` is on (`make_shot.py`). An app draws
  every frame and does not have this trouble.
- *The materials were not marked for Nanite.* One unmarked or see-through slot sends the
  whole mesh to its fallback, and in `-game` the engine does not mark them itself. By default
  the fallback is cut to 1% error: 5,266 triangles of the Glessner House's 1,461,164. The
  masters are now marked, and each mesh's fallback is kept whole, so either way of drawing
  shows the same house.

`--nanite off` renders without it, `--nanite all` gives it the web's own layers too.

A master's own triangles are what a walker stands on and is stopped by, except its plants
(`slice_rules.is_soft`: blades of grass, wall vines, glasshouse leaves). The Glessner lawn is
20,000 blades 2 mm wide; solid, they held a walker fast at 120 frames a second and slowed him at 60.
`build_slice_app.py` has the packaged app trace lines through every kind of plant, and walks
`routes/lawn_crossing.1904.txt` at a fixed 120 frames a second.

Rendering needs Xcode's Metal Toolchain (`xcodebuild -downloadComponent MetalToolchain`,
about 840 MB; Xcode 27.2 no longer ships it).

```sh
node export_web_slice.mjs --year 1904 --half 200 --out ~/Chicago4D/web-slices/1904-spawn \
  --url https://dev.chicago.polecat.live/4d/dev/
python3 run_slice.py --engine '/Users/Shared/Epic Games/UE_5.8' \
  --project-dir ~/Chicago4D/unreal-web-slice --slice-dir ~/Chicago4D/web-slices/1904-spawn
python3 compose_pair.py ~/Chicago4D/web-slices/1904-spawn
```

The Glessner comparison (T-3907), from the tour's own anchors, with the full-detail masters.
Export its slice with `--tree-near 150`: the page draws an elm in full only within 10 m of the
visitor, so otherwise the elms at the great arch are missing.

```sh
python3 ../../../tools/recover_glessner_v4.py --materialize   # its master is stored in parts
node capture_views.mjs --year 1904 --out ~/Chicago4D/web-slices/1904-views \
  --url https://dev.chicago.polecat.live/4d/dev/
python3 run_slice.py --engine '/Users/Shared/Epic Games/UE_5.8' --masters \
  --project-dir ~/Chicago4D/unreal-web-slice --slice-dir ~/Chicago4D/web-slices/1904-spawn \
  --views ~/Chicago4D/web-slices/1904-views/views.json
```

Without the Metal toolchain, `--steps import,masters,figures,dress,shot` does all that can be
done, and `--steps materials,render,pairs` finishes it later.

`--url` can be the dev preview or a local `publish.sh` site; the stamp records
the renderer version either way. `?keep-geometry=1&residency=0` are added so the
page keeps CPU copies of geometry and full-resolution textures.

## A whole year, as tiles

`export_tiles.mjs`, `tiles_bundle.py` and `run_tiles.py` read a whole year out of the
same renderer as 200 m tiles and bring it into one World Partition level, with trees and
plants as shared instances. A second run with unchanged data writes nothing and opens
neither the browser nor the editor. The contract is [docs/unreal/TILES.md](../../../docs/unreal/TILES.md).

```sh
node export_tiles.mjs --year 1835 --out <export>
python3 run_tiles.py --engine '/Users/Shared/Epic Games/UE_5.8' --project-dir <project> \
  --export <export> --source <chicago/4d>
```

## What a slice does not carry yet

- Shader patches other than the ground's (street wear, plank grain, wind) are
  named in the stamp's `unsupported`, not baked. The ground bake keeps the finer
  of the near tiles and the far base and drops the other where both overlap.
- Figures loop their recorded few seconds in place: no root motion, no path
  following, and the web's cloth and hair dynamics do not travel. Horses and
  swaying plants are frozen at the pose they held at export.
- Instances are baked into merged meshes: Unreal's glTF reader has no
  `EXT_mesh_gpu_instancing`. A whole year (below) carries them as prototypes and
  instance lists instead.
- No collision beyond terrain and streets, no walker, no cards or provenance UI.
  Those stay with the native app and the PARITY.md rows.
- No human figure is generated here: figures come from the portable-humans
  pipeline the web renderer already draws, under AGENTS.md's 2026-10-16 ruling.
