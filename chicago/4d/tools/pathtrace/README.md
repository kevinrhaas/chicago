# Path-traced stills (T-4173)

Offline, physically lit stills of the town, rendered from exactly what the app holds at one
camera pose. Nothing here is loaded by the app or changes how it draws; Bill's PC and the
phones keep the same renderer. The stills are for the gallery, the site and print. A visitor sees nothing new in the app, so
the tool carries no What's-New entry.

**How it works.** The app draws with a raster renderer: shadow maps, a fill light, and
shaders that paint the prairie, soot, weathering and signs. A path tracer instead follows
light from the sun and sky as it bounces off the ground and walls, through glass and off
water. So the export carries three things from the running app, and Blender's Cycles path
tracer lights them:

| from the app | how | used for |
|---|---|---|
| the geometry around the camera | `scene_export.js`: plain, instanced and batched meshes unrolled, skinned people posed as they stand, baked to world space, one mesh per material, textures read back from the GPU | everything the light hits |
| the app's own **albedo** in the frame | the frame drawn again under a flat white light of exactly pi, no sun, sky, fog or tone curve | projected from the camera onto what it sees, so the procedural ground and every shader-painted surface keep the app's colour |
| the app's own **sky**, all round | a cube camera with everything but sky and clouds hidden, unrolled to a panorama | what the camera and reflections see (the app's clouds); the light comes from a physical sky and sun at the app's bearing and height |

The near ground cover (`flora-*`) is placed and turned to the eye by its vertex shader, so its
instance matrices are not where the app draws it; it is left out of the geometry and reaches
the still as colour on the ground (`opts.keepFlora` brings it back for experiments).

## Run it

1. Boot a year with the film server, keeping the page copies of the geometry:

       node tools/site_films.mjs --year 1904 --ctl /tmp/pt1904 \
         --url https://dev.chicago.polecat.live/4d/dev/ --query keep-geometry=1   # add --gpu on a machine with one

2. Queue jobs (files in `/tmp/pt1904/queue/`): an hour, the frame size, then one `export` per view:

       {"type":"eval","js":"api.nameCards?.setShown(false); await api.timeOfDay.set('16:00'); for (let i=0;i<6;i++) api.step()"}
       {"type":"viewport","w":1920,"h":1080}
       {"type":"export","pose":{"e":1407,"n":-3194,"alt":2.0,"look":[1372,-3226,7]},
        "still":"1904-glessner-raster.png","out":"1904-glessner.glb","steps":8,
        "opts":{"near":220,"far":2500}}

   Each export writes `out/NAME.glb`, `NAME.json` (camera, sun, fog, counts, materials),
   `NAME-albedo.png`, `NAME-sky.png`, and with `still` the app's own frame from the same pose.
   `opts`: `near` (m, everything within it is kept, seen or not, for shadows and bounce light),
   `far` (m, beyond `near` only what the camera sees), `maxTriangles`, `maxTextureSize`,
   `keepFlora`, `albedo: false`, `sky: false`.

3. Render with Blender 4.5 (the binary, or the `bpy` 4.5.3 wheel on Python 3.11):

       blender -b --python tools/pathtrace/cycles_render.py -- out/1904-glessner.glb 1904-glessner-pt.png \
         --samples 256 [--device GPU] [--exposure 0] [--sun 6] [--sky 1] [--appsky 1] \
         [--project 1] [--haze_amount 0.35] [--no-haze] [--blend scene.blend]

4. Side by side: `python3 tools/pathtrace/side_by_side.py RASTER.png PT.png OUT.jpg`.

**Cost.** Measured in a 4-core cloud container (CPU, no GPU), 2026-12-12:

| view | export | triangles | Cycles 1920x1080 |
|---|---|---|---|
| 1812 fort | 45 s | 1.5 M | about 2 min at 192 samples |
| 1871 Court House | 40-60 s | 2.1-2.3 M | about 4 min at 160-192 samples |
| 1904 Glessner / Prairie Avenue | 1-2 min | 5.2-5.5 M | 6-9 min at 160-256 samples |

Booting a year takes 1-5 minutes first. A laptop GPU (`--device GPU`: Metal, OptiX or CUDA)
renders many times faster. Run one app browser at a time, and do not run Blender beside a
1904 export: both need most of the container's memory.

## What it does not do (yet)

- Shader motion (wind, cloth) is frozen as the vertex data holds it; near grass is colour only.
- Off-frame surfaces keep their exported colour (the app's base colour or texture), which
  only reaches the still through bounce light and reflections.
- The haze is the app's fog laid over by depth, not a volume.
- A figure the app moves in its shaders and not in its meshes (some horses at a stand) is
  missing from the export and leaves a faint ghost where the projected colour falls.
- Flat ground pieces that overlap at one height are lifted apart by up to 1 cm per piece
  (`lift_overlaps`, each connected piece whole), or the pair would shade black; leaf cards cut their translucent layer
  by their alpha. Both are in `cycles_render.py`.
