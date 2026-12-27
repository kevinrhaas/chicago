# Chicago 1835 — standalone Mac preview

This is a native Unreal renderer of the committed 1835 terrain and structure
glTF assets. It launches without Unreal Editor, a browser, or a streaming server.
It is a development preview of an evidence-bounded reconstruction, not a released
historical scene. Consult the source JSON sidecars for confidence and provenance.

## Playing

Open `Chicago4D.app` in the packaged `Mac` folder. Keep the packaged output
together when moving it. This first target is Apple Silicon (`arm64`); Intel Macs
and Windows have not been built or validated by this slice.

- WASD: walk; mouse: look.
- Space: jump.
- E: open the card of the building you are looking at. Its name shows under the dot in the middle.
- M: open the map and places.
- Escape: close what is open. With nothing open it pauses. The pause screen lists every key and
  holds the only ways to restart at the starting point and to quit.

In the map, type to search; Up and Down pick a row, Enter opens its card, Page Up and
Page Down scroll the card. North is always up and your arrow turns. "Whole field" and
"Close up" change the view; click a building to choose it. The town goes on behind the map
but takes no keys. Escape closes the card, then the map, and you are walking again. A card
gives the place's grade, each fact with its own grade and sources, its citations, and
whether its record is under review; it says so when a source is missing.

"Jump there, no walking" stands you on open ground beside the place, facing it. It is a
teleport and counts for no walking test; you land walking, with collision on. If this
build has no open ground there it says so and leaves you where you are.

The character has a walking collision capsule and camera, with no human mesh.
The app starts in Chicago with no gameplay debug overlays. Solid terrain and
buildings use triangle collision for this preview; water has no blocking collision.
Each structure type states what it stands on (`Scripts/ground_contact.py`,
`STANDS_ON`): buildings, stockades and camps stand at the lowest ground under the feet
of their walls, the browser renderer's own rule; bridges and piers stand on the
water plane. Until T-1473 the importer used the lowest of 25 points across the mesh's
bounding box, which put the Green Tree Tavern 1.6 m in the ground.
`tools/check_unreal_ground_contact.py` measures every wall and door against the
heightfield, and `verify_scene.py` against the imported terrain. What is still past a
limit, in the browser as well, is listed with its reason in `KNOWN`.
The importer turns Nanite off: Interchange turns it on, and collision then used a
fallback that kept 251 of the ground's 1,303,760 triangles, so the town stood on one
surface and the walker on another, metres apart in places. Collision is two-sided,
as the masters' materials are. The bridges, piers, fort parade and many a porch are wound
face down, and the engine's walker slides over a face that points down as if falling, so
the importer turns such floors up in its own copy of the GLB (`floors_up`).
Structure bearings use explicitly named Unreal yaw; the garden fence stays upright
at its 53-degree ground bearing. The verifier checks every structure for zero pitch
and roll, and checks the garden fence world height remains below 1.5 metres.
Restart, on the pause screen, returns you to the start if you leave the useful walkable area.

## Coverage

Included: the selected scene's committed terrain GLBs, structure GLBs, their
imported materials, sidecar positions/orientations, first-person walking, daylight,
and a small controls overlay.

Included from `places/build_places.mjs`: the year's place data, the map, search and
place cards. Not in the cards: people, businesses, pictures, liberties and open questions.

Missing: browser-generated streets, flora, props and enclosures; routes to a place,
the confidence view and time travel; a water-boundary gameplay policy;
full renderer parity and bridge-route validation. `import_report.json` names skipped
records and review-required records. Do not describe this as the full browser game
ported to Unreal, or mark the historical scene released on this build's account.

For subsequent update rounds, follow the [build-and-release runbook](../../docs/unreal/BUILD-AND-RELEASE.md): select a passing dev revision, build a fresh checkout, test, and publish a versioned prerelease. The [parity tracker](../../docs/unreal/PARITY.md) identifies features that a rebuild alone cannot add.

## Rebuild on a qualified local Mac

Prerequisites: a licensed Unreal Engine **5.8.2** installation, Apple Silicon Mac,
full Xcode selected as the developer directory, Python 3, and a clean checkout of
the repository's chosen `dev` revision. The local validation used Xcode 27.0.
Compilation and cooking need substantial free disk space and memory.
Cooked files are written directly to disk (`bUseZenStore=False`), so packaging
does not depend on an ephemeral local Zen storage process surviving the cook.

Run from this directory, choosing **new** output directories outside iCloud Drive
or synced Desktop/Documents folders:

```sh
python3 build_mac.py \
  --engine '/Users/Shared/Epic Games/UE_5.8' \
  --project-dir "$HOME/Chicago4D/build-project" \
  --archive-dir "$HOME/Chicago4D/build-output"
```

The script refuses existing output directories and an uncommitted source tree.
It builds the editor module, imports source GLBs into a fresh project, then uses
Unreal AutomationTool to build, cook, stage, package and archive the Mac app.
The existing Blender files and original Unreal prototype are untouched.
The receipt records the source revision, engine version, imported coverage and
executable hash. A successful package still requires a real play test.

Generated `.uasset`/`.umap` content, binaries and caches are not hand-authored assets:
recreate them with this script. The original glTF and license/provenance records
remain in the repository's `assets/` and `data/` directories. New source for this
adapter is confined to `renderers/unreal/`; no engine binaries are redistributed
in Git. This fresh-build workflow deliberately does not implement T-1358's
incremental bundle update/retirement contract.

## Signing and distribution

This configuration uses Apple's **Sign to Run Locally** setting and does not
require an Apple developer account to build on the local Mac. It is not a
Developer ID signed/notarized public download. Qualify signing, notarization,
license notices and a second-machine test before distributing it broadly.
Do not disable Gatekeeper to solve a distribution problem.

## Execution restriction

A generic remote web worker cannot build or validate this app. It needs the
engine installation, compatible SDK, local GPU and graphical session. A future
Mac build runner can automate packaging once those prerequisites are installed
and authorised; installing or renting a runner is not part of this ticket.
Streaming, server deployment and Windows packaging remain separate work.

## Packaged movement check

Run the packaged executable with
`-ChicagoWalkTest -RenderOffScreen -unattended -nosound > /absolute/path/walk.log 2>&1`.
This opt-in check ignores keyboard and mouse input, fixes the heading south,
waits for the character to settle, walks forward through the
normal character movement component, backs away, records position/speed/grounded
state each second, and quits after 21 seconds. It does not teleport, enable flight,
or disable collision. `CHICAGO_WALK_TEST_RESULT PASS` means the character finished
grounded, moved horizontally, and stayed near its starting elevation. It is a
spawn-route smoke check, not proof of every wall, bridge or river boundary.

Read the per-second readings to distinguish a wall stopping motion from a failure
to move. Also open the app normally to inspect materials and test mouse look,
restart and quit. This switch is off for an ordinary double-click launch.

## Place data and its tests

```
node places/build_places.mjs --all --out DIR     # derives its inputs, then one file a year
node places/check_places.mjs DIR                 # against the raw records
node places/check_places.mjs --self-test DIR     # and proof that the check catches a fault
node places/capture_web_names.mjs --year 1904 --out web_1904.json   # needs a local server and Playwright
node places/check_places.mjs DIR --year 1904 --web web_1904.json    # against the running web page
```

The builders put the year's file in `Content/ChicagoData`, and `Chicago4D.Build.cs` stages it.
The native tests need no graphics:

```
UnrealEditor-Cmd Chicago4D.uproject /Engine/Maps/Entry -game -nullrhi -RenderOffScreen \
  "-ini:EditorSettings:[/Script/UnrealEd.CrashReportsPrivacySettings]:bSendUnattendedBugReports=False" \
  -unattended -nosound -ExecCmds="Automation RunTests Chicago4D; Quit"
```

`-ChicagoPlacesTest=sauganash_hotel` on a real map, packaged or not, plays the whole path with real
key events: open, search, card, jump, walk, Escape, pause, restart. It logs `CHICAGO_PLACES_TEST_RESULT`.

On a Mac `-RenderOffScreen` still has the real mouse: a run that captures it freezes the pointer of
whoever is there and turns with their hand. `-unattended` keeps the walker and the map off it once the
level is up. A streamed run (`-unattended` with `-PixelStreamingURL=` or `-PixelStreamingConnectionURL=`)
keeps off it too, but looks around with the mouse of the page; `ChicagoMouse.h` holds the rule. Known
fault there: the first click can swing the view, and equal sweeps do not always turn it equally far. The
engine takes the mouse at launch before all this, so every off-screen run of the app also needs:

```
"-ini:Input:[/Script/Engine.InputSettings]:DefaultViewportMouseCaptureMode=NoCapture,[/Script/Engine.InputSettings]:DefaultViewportMouseLockMode=DoNotLock,[/Script/Engine.InputSettings]:bCaptureMouseOnLaunch=False"
```
