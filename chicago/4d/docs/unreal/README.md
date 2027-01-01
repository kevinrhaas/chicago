# Chicago 4D → Unreal → streamed application

## Standalone updates and parity — 2026-09-20

The standalone Mac preview and downloadable prerelease now exist. Use the [build/release process](BUILD-AND-RELEASE.md) for the next update and the [parity tracker](PARITY.md) for missing web features. T-1472 through T-1475 add on-demand builds, placement repair, flora and navigation; existing T-1360 owns roads. Native parity comes before streaming. The prototype evidence below is historical, not the current build entry point.

Owner request, 18 September 2026: regularly build downloadable game assets, complete the
Unreal rendition, fix the black-bar/static corruption seen during play, and eventually
pull or push a tested build onto a server. Queue this programme after South Through Time
and before Loop Improvements. Keep work needing Unreal off the remote web worker.

## Current evidence, not a release

A local spike on the owner's Mac created `Chicago4D_UE` with Unreal 5.8. The engine log
identified 5.8.2. The source was the local `custom-t1222/chicago/4d` checkout, NOT a promise
that today's dev has identical asset counts. The generated map is
`/Game/Chicago4D/Maps/Chicago1835_Preview`.

The spike imported 382 structure GLBs plus ground and water (384 static mesh actors,
388 total actors). Sidecar placement was converted from metres to Unreal centimetres;
glTF `(x,y,z)` converts to Unreal `(x,z,y)`, so ENU becomes `(100e,-100n,100h)`.
Facade bearing maps to actor yaw; a viewer yaw clockwise from north maps to Unreal yaw
minus 90 degrees. Ground anchoring samples the scene epoch heightfield; water-anchored
structures use the datum's water plane. Check these against the engine version in use.

The saved verification found the expected collision flag on solid meshes and plausible
Sauganash dimensions. Water has NoCollision, but its import generated empty convex-hull
warnings; fix the import settings rather than suppressing these logs. A streamed image
of the Sauganash and keyboard input were observed in Chrome at `http://127.0.0.1`.
This does NOT establish complete traversal, reliable spawn, fidelity, long-session stability,
remote networking, or safe packaged-build behavior. Diagnostic `BugItGo` was used to reset
the view; it enables ghost mode, so that part of the demonstration is NOT collision proof.
A future traversal receipt must explicitly use normal walking with cheats off.

The owner subsequently reported frequent black-bar/static noise. It was reproduced on the same Mac
and its cause found; see [Streaming defect](#streaming-defect-black-bars-and-static-t-1359). The
unsupported `endpointIdConfirm` and `layerPreference` messages in that log were not the cause.

The spike has no web procedural streets, flora, props, enclosures, information cards,
confidence visualization, epoch-switching UI, or faithful material/lighting parity.
Nine imported sidecars retained `review_required`; the report identifies them. Existing
Indigenous-history/review constraints continue to apply. The rule against human figures that held when this
was written was lifted by the owner on 16 October 2026 (`AGENTS.md`, "Standing constraint — 1835 and Indigenous history").
The launch-time skeletal-mesh show flag is only a prototype expedient, not a shipped pawn.

`prototype/` preserves the small scripts and reports as **reference text**, not production
entry points. They contain original local paths, overwrite the preview map on rerun,
reuse existing imports without a source-hash check, do not remove retired assets, and
continue after some per-asset errors. They must be hardened before automation. No binary
assets, credentials, raw engine installation, server config, or private research deposit
are copied here. Source asset licenses remain authoritative.

## Deliverables and progression

1. **Scene bundle:** engine-neutral GLB, JSON sidecars, scene/epoch and terrain resources,
   referenced textures, runtime-safe provenance, license inventory, and checksums. This
   is what the existing Blender bake can publish without Unreal. Preserve master assets
   independently of web-optimized derivatives; compatibility decides which Unreal consumes.
   **Contract and packer exist since 2026-10-04 (T-2067):** [SCENE-BUNDLE.md](SCENE-BUNDLE.md),
   `tools/scene_bundle.py`. Publishing from the scheduled bake is T-2068.
2. **Unreal project/import:** pinned engine/plugin configuration, importer, materials,
   playable map and pawn, collision/navigation decisions, incremental update behavior.
   Generated Unreal caches and local absolute paths are not the portable source.
3. **Cooked application:** target-OS build made with the matching SDK/toolchain, carrying
   the exact accepted bundle digest. This is what a GPU streaming host runs; uploading a
   GLB archive alone cannot produce a playable server. A Mac executable is not a Linux build.
4. **Deployment release:** application plus matched signalling/frontend versions, runtime
   configuration, health checks and rollback. Engine binaries are not casually redistributed
   inside a publicly downloadable source-asset bundle.

Each immutable release records source commit, scene dates, asset hashes, generator/Blender
pin, bundle schema, Unreal version where applicable, target platform, build id, and test
receipts. Build a consistent snapshot; never mix sidecars from one commit with meshes from
another. Stage updates, validate checksums and schema, then switch the active release
atomically. Keep the last known good release. Failures leave its pointer untouched.

Start by attaching versioned bundles to the existing successful scheduled bake and a manual
build path, rather than inventing a second schedule that races it. Record actual cadence,
retention and download instructions. An expiring CI artifact needs explicit expiry and a
stable discovery mechanism; durable releases/storage must be deliberately selected. Verify
availability from a fresh consumer. No new paid storage or public deployment is authorized
merely by filing these tickets. Workflow changes need the owner-visible PR required by
AGENTS.md. Continue the dev/main promotion boundary.

## Where work can run

| Work | Eligible environment | Owner presence |
|---|---|---|
| Contracts, source changes, manifests, checksums, CI configuration and runbooks | Remote web worker | Normally unnecessary |
| Geometry generation, texture baking, reproducibility and bundle assembly | Existing pinned Blender bake runner | Normally unnecessary; web worker must not install Blender to bypass the established boundary |
| Unreal import, material/lighting review, walking, Mac encoder corruption | Owner's Mac initially; exact project/engine/GPU/browser access required | Coordinate an available session for first diagnosis, access prompts, and final visual review |
| Unreal automated import/cook/package | Qualified licensed Unreal build runner with matching SDKs and storage | Initial provisioning/authentication/terms may require owner; routine runs should not |
| Pixel Streaming runtime and corruption/network QA | Supported GPU encoder + driver + display/render context + matched signalling/frontend + real browser | Initial reproduction and external-network checks as needed |
| Host promotion and public network/security setup | Approved staging/production host with scoped credentials and cost limit | Required for unapproved costs, terms, credentials or public exposure |

A remote Unreal runner is an option, NOT assumed available. Inventory OS/architecture,
engine license/account access, installation route, SDK/toolchain, GPU and encoder access,
RAM/disk/cache budget, session/display constraints and permitted runtime. A headless CPU
machine may support some build steps while being unable to render/encode/validate a stream.
Do not assume installing the engine cures a missing GPU. Do not install it in an ephemeral
web worker merely to discover the job cannot finish. Prepare an exact provisioning proposal
and obtain any necessary license/terms, host and cost approvals, then prove import, cooking
and streaming separately. Until that evidence exists, local tickets stay held.

## Enforced execution holds

Engine and deployment tickets are `state: blocked-tech`, with explicit `blocked_on` text.
The existing `list --workable` excludes them and `claim` refuses them. Their `# HOLD`
references in QUEUE are deliberately comments: the parser reads only bare T-NNNN lines.
A heading or an invented metadata field alone would not enforce this protection.

Unblocking is an assigned coordinator action, not a web loop's workaround. Inspect every
prerequisite receipt and the CURRENT executor's capabilities. Dependency completion alone
does not prove engine access. Open an engine ticket only immediately before an eligible
worker claims it; if access is lost, restore `blocked-tech` before handing it back. Since
this scheduler has no capability-scoped claims, do not leave an unclaimed engine-only ticket
open in the general queue. Use the reserved position in this band when unblocking—the tool's
append-to-bottom default does not reflect the owner's ranking. The owner authorizes this
section order, not reordering the rest of the queue.

Remote preparation may be a bounded successor assigned to a remote worker, but it cannot
close the parent acceptance requiring engine evidence. Never substitute `needs_bake` for
Unreal eligibility: it describes the existing Blender boundary only. Report held work and
its unblocking conditions; do not repeatedly attempt it or manufacture successful receipts.

## Completing scenery parity without duplicating the web renderer

T-0252 already owns the cross-renderer export decision; this request supplies its missing
consumer and authorizes pursuing portable scene assets. Resolve the export contract there.
**Decided 2026-10-03:** [GLB-CONTRACT § Layers drawn at load](../GLB-CONTRACT.md) holds the
rule (none is baked; each layer is exported by the module that draws it, stamped with its
heightfield) and the per-layer inventory this section asks for. No layer has a parity
receipt yet.
Inventory current layers, including streets/alleys, frontage/plank walks, wharves and bridge
approaches, flora, fauna subject to project constraints, fences/enclosures, yards/wells,
boats/wagons/camps/signage, water/terrain material detail, atmosphere/lighting, confidence
and source cards, and year/epoch behavior. Do not call the historical nine-layer list a
complete current inventory. Do not make up people or bypass review flags: figures
come from the web's own day through the portable-human files ([TILES.md](TILES.md#the-people)).

For each layer record its source, seed, ground/water dependency, portable representation,
material/textures, instancing/LOD/collision policy, unsupported features, license and parity
receipt. Terrain-dependent geometry must rebuild against the same epoch/heightfield, retaining
re-derivation gates. Avoid a second independent implementation of historical placement rules.

First demonstrate one street corridor exported, imported, and walkable. Then take one bounded
layer or corridor per successor, in this same band, recording the remaining inventory before
closing the predecessor. Do not close the epic because the first corridor works. Subsequent
slices cover material fidelity, instancing/LOD, lighting, interaction/provenance, multiple
scene dates, and measured performance as well as geometry. Newly generated assets retain
license records and the existing research confidence rules.

## Streaming on this Mac

Epic's server and the game both run on the Mac. The page and the server listen on 127.0.0.1 only.
The game itself also opens encrypted video sockets on the Mac's network addresses and, in Development
builds, trace port 1985 on all of them; stock Unreal has no switch for either.
Build Epic's Pixel Streaming infrastructure for the engine's version once (`npm install`, then
`npm run build:all:cjs` in its top folder), then:

```sh
python3 renderers/unreal/streaming/run_stream.py \
  --server <PixelStreamingInfrastructure-UE5.8-0.1.0>/SignallingWebServer \
  --project <X.uproject> --map /Game/Chicago4D/Maps/Chicago1835_Preview   # or --app <X.app>
```

Open the address it prints; Ctrl-C stops both. The preset is H.264, 1920×1080, off screen, 60 fps
cap, and **the GPU fence on**. A project started without the launcher needs
`-PixelStreamingCaptureUseFence` on its command line (PixelStreaming 2 has the fence on by default).

**The Mac's own mouse.** On a Mac a game can capture the real pointer, even off screen. The launcher turns
that off unless you pass `--window`. Whether the player can still look around from the page depends on the app:

- **Apps built with `ChicagoMouse.h` (T-1475)** can. The T-1475 test measured the view turning from the page,
  stopping while the map was open and turning again after it closed.
- **The prototype project and other apps without it** cannot; walking with the keys still works. Tested on
  27 December 2026: the mouse sweeps that brought the town into view in earlier runs left the view on the sky.
  Such an app needs `--take-mouse`, which lets it hold the Mac's own pointer: only when someone chooses that.

In ten minutes of fence-off runs with that setting the Mac's pointer never moved. Nobody was using the mouse at
the time, so whether it stayed free to move was not tested. The 10-minute run at the preset, below, was made before
the setting.

The first run of an uncooked project builds mesh distance fields for many minutes ("Preparing
Mesh Distance Fields" on screen). Those builds keep the workers that watch the fence busy, so
the picture stutters or stops until they are done (about 16 minutes here). They are kept for the
next run.

## Streaming defect: black bars and static (T-1359)

**Cause.** The legacy PixelStreaming plugin leaves `PixelStreaming.CaptureUseFence` off except on
D3D11 and AMD. It then hands a frame to the encoder as soon as the copy is *queued*, and the Mac
encoder reads that texture with the CPU at once. Parts the GPU has not written yet are encoded as
they are: black strips 16 pixels tall, speckles of the old picture, and tears where the lower part
belongs to another frame. With the fence on, the frame waits until the copy is done.

**Where it starts.** At the hand-over from the GPU to the encoder. The engine's own saved frames were
clean at the moments the stream was spoiled; the encoder's output, before any network, already had the
bars. No packet was lost in any run.

**When.** At any time. With the fence off, one session of twenty 25 s runs (27 December 2026, town in view,
each case four times in turn) had bars in every case:

| Fence off, one thing at a time | Frames checked | Spoiled |
|---|--:|--:|
| Camera still, nothing touched | 6,018 | 10 (0.17 %) |
| Page resized every second | 5,987 | 8 (0.13 %) |
| Reconnected about every 5 s | 4,093 | 10 (0.24 %) |
| Page loses focus to another tab and gets it back | 5,975 | 16 (0.27 %) |
| Walking, no turning | 6,163 | 19 (0.31 %) |

Every spoiled frame was also seen by eye. The rates do not rank the cases: over the session they fell for all of them
together, from 36 spoiled frames in the first round to 8 in the last. The Mac was shared with other work. In the
focus runs the page lost focus but Chrome still called it visible, so a hidden or minimised page is not measured.

Setup: MacBook with Apple M5 Max, 48 GB, macOS 26.6.2 (25G83); UE 5.8.2 (CL 56702186), Metal SM6;
Chrome 159.0.8154.113; signalling server wilbur 3.0.0 with the ue5.7 0.1.2 frontend (the setup that
showed the bars) or the ue5.8 0.1.0 one. H.264 baseline 42001f, constant bitrate, WebRTC limit 100 Mbit/s.

30 to 60 s runs of the same walk and turn, off screen, each in a fresh process (26 and 27 December 2026).
Every decoded frame was checked (one flagged frame in the fence-on row was a roof edge and is not counted):

| One change at a time | Runs | Frames checked | Spoiled |
|---|--:|--:|--:|
| Setup that showed the bars: legacy plugin, 5.7 server, 1080p, no cap, fence off | 7 | 22,440 | 177 (0.79 %) |
| … **fence on** | 7 | 15,888 | 0 |
| … 5.8 server | 2 | 6,448 | 56 (0.87 %) |
| … 60 fps cap | 1 | 2,679 | 30 (1.12 %) |
| … 720p, 30 fps | 1 | 1,390 | 1 (0.07 %) |
| … 5 Mbit/s limit | 1 | 2,437 | 1 (0.04 %) |
| … VP8 | 1 | 1,058 | 0 |
| … Epic's template map | 2 | 3,831 | 9 (0.23 %) |
| … template map, **fence on** | 2 | 3,980 | 0 |
| **The preset: 5.8 server, 60 fps cap, fence on** | 1 | 2,173 | 0 |
| … at 720p, 30 fps | 1 | 1,376 | 0 |
| PixelStreaming 2, 5.8 server, its defaults | 1 | 3,851 | 0 |
| … fence off | 1 | 3,785 | 0 |
| … fence and media capture off | 1 | 5,349 | 0 |
| … fence on, media capture off | 1 | 3,238 | 0 |

So the server version, map, frame cap, resolution and bitrate are not the cause. VP8 takes another
copying path and ran at 23 fps. The VP8 and PixelStreaming 2 rows are one short run each. The template
map showed the bars in one of its two runs.

**Ten minutes at the preset** (657 s on a quiet Mac, normal walking, no cheats, 12 reconnects, 52 page
resizes, fast turns). Chrome decoded 37,359 frames over the 13 connections; 37,084 were checked and none
was spoiled. The other 275, about 22 at the start of each new connection, passed before the checker was
attached; it now attaches at once. The checker flagged four frames, all shadows under eaves seen by eye.
Its rule for strips was tightened after the run. Only those four frames had been saved, so the new rule
passed them but was not rerun over the whole run.

60 fps median, 59 at the 5th percentile, with dips only at the reconnects. No frame was dropped and none
of 4,813,256 packets was lost, by Chrome's counters: they restart with each connection and were read
once a second, so up to the last second before a reconnect is not covered. Round trip 1 ms or less;
38 ms from receiving a frame to having it decoded, most of it Chrome's jitter buffer.

Delay from key press to picture is **not measured**. Twenty key presses were tried; the walker gets up to
speed so gently that its first moving frame cannot be told from compression noise.

Not tried: other browsers, capture from a visible window, changing the game's own resolution while
streaming, a packaged app, and a viewer on another machine.

Letterboxing is something else: an even border at the edges that stays from frame to frame.
`frame_faults.js` reports it separately and does not count it as a fault.

To measure a running stream: `node renderers/unreal/streaming/watch_stream.mjs --out <dir>
--seconds 60 --drive walk` (or `full` for resizes and reconnects). It opens its own Chrome, checks
every decoded frame, saves the bad ones and writes the WebRTC counters. Its tests are
`test_frame_faults.mjs` (in `tools/check.sh`) and `test_watch_stream.mjs` (needs Google Chrome).

## Server handoff

Prefer a pull-by-digest staging update to broad push credentials unless the chosen host needs
push. Dry run, disk-space checks, digest/signature policy, atomic activation, health probe,
rollback, log retention and startup supervision are required. Keep tokens/TURN credentials in
secrets, not assets/logs. Decide one shared session versus per-user instances explicitly and
measure capacity before scaling. Authenticate/protect signalling as appropriate; qualify TLS,
WebSocket routing and STUN/TURN from an external client, not just localhost. Start with one
approved staging host. Production promotion is a separate owner action.

## Primary references (checked 18 September 2026)

- [Epic: Pixel Streaming reference](https://dev.epicgames.com/documentation/unreal-engine/unreal-engine-pixel-streaming-reference) — platform/encoder requirements and settings.
- [Epic: Getting started](https://dev.epicgames.com/documentation/unreal-engine/getting-started-with-pixel-streaming-in-unreal-engine) — engine-matched infrastructure branch and streaming setup.
- [Epic: official infrastructure](https://github.com/EpicGames/PixelStreamingInfrastructure) — versioned server/frontend packages.
- [Epic: containers overview](https://dev.epicgames.com/documentation/unreal-engine/overview-of-containers-in-unreal-engine) — development/runtime container options; availability is not proof of this runner's capabilities.
