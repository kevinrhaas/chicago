# Rebuild Chicago 1835 after an update

**For the walkable year slices, use the one command below** (T-1472). The rest of this page
is the older manual path for the committed-only 1835 app, `renderers/unreal/build_mac.py`.
A web worker cannot package either just by checking out the repository.

## The on-demand build

```sh
cd chicago/4d/renderers/unreal/web_slice
python3 build_latest_app.py --select-only                                  # what would it build?
python3 build_latest_app.py --root ~/Chicago4D/releases/slices --version 0.2.0
python3 build_latest_app.py --root ~/Chicago4D/releases/slices --version 0.2.0 --sha <40-hex>
```

**Who can run it, and on what.** Anyone at an Apple Silicon Mac with licensed Unreal 5.8.2,
full Xcode with its Metal compiler (`xcrun metal --version` answers; an Xcode update can remove
it, and `xcodebuild -downloadComponent MetalToolchain` puts it back), Node with Playwright
(`--playwright <dir>` when Node cannot find it), Python 3.9 or later with Pillow and numpy,
`gh` signed in with read access, ffmpeg for films, and 60 GB free. There is no GitHub dispatch: no hosted
runner can render, and none is registered.

**What it builds.** The newest push to `dev` whose required `gate` job succeeded, or the `--sha`
you name if its own newest gate run did. It prints every newer commit it passed over, with the
reason. A missing, pending, cancelled or failed gate is refused, as is a commit that is not on `dev`.
Everything comes from one detached worktree at that commit: the site is published there, the
slice exported from that site, the building masters hash-checked against the record of the web
copies made from them, and that commit's own `build_slice_app.py` packages it.
A slice whose picture of the ground is empty is refused: commits between 2026-12-17 and the exporter's
`warm=0` make one, because the build uses the exporter of the commit it builds.

**What you get**, in `<root>/<UTC time>-<year>-<commit>/`, a new directory every time:
`package/` (the app and its walks), the ZIP, `SHA256SUMS.txt`, `build-receipt.json`,
`release-notes.md`, `logs/`, and the `source/` worktree and `project/` it was made in. A second
build of one commit says which attempt it is. The ZIP is opened again and its signature and
binary compared before the build counts as tested.

**When it fails** it stops at that step, writes `failed.json`, and leaves `<root>/latest-tested.json`
naming the earlier build. That file moves only after every step and walk passed, and carries the
build it replaced under `previous`: **rolling back** is using that build's ZIP.

**Publishing is not part of it.** The last step is `tools/publish_preview.mjs` without `--apply`,
which says what it would upload to the private preview bucket (T-3956) and changes nothing. Look
at the changed layers beside the web app first (the receipt says `visual_review: REQUIRED`), then
run that command yourself with `--apply`. It sends the tested ZIP itself (`--zip`,
`--zip-sha256`): zipping the app a second time gives other bytes than the ones that were walked.
Preview 0.2.0 went out this way on 2026-12-27.

**Keeping and clearing.** Nothing is deleted for you. Keep the tested build and the one before
it; for older ones remove the worktree with `git worktree remove <dir>/source`, then the directory.

`python3 test_build_latest_app.py` checks the choosing and refusing against recorded gate runs;
`--live` also asks GitHub. A walk alone, timed and filmed, is
`python3 walk_slice_app.py --app <app> --route routes/glessner_door_to_stable.1904.txt --out <new dir> --film`.

## What “latest best” means for the manual path

Use the newest successful **dev push** run of `chicago-4d-check.yml`, pin its full
commit, and build all source/assets from that revision. A newer dev commit whose
gate is pending or failing is not selected. A green repository gate is necessary,
but it does not replace Unreal build, placement, rendering or packaged-play tests.
Do not describe missing web layers as present just because their data is newer.

A source update requiring newly baked assets must pass the existing staleness/bake
contract first. Do not mix fresh JSON with GLBs copied from another build. The
current native adapter imports only the coverage stated in its README; consult
[PARITY.md](PARITY.md) for unfinished layers.

## 1. Prepare and pin the source

Use an Apple Silicon Mac with licensed Unreal **5.8.2**, full Xcode selected as its
developer directory (qualified with Xcode 27.0), Python 3, Git, GitHub CLI with repo
read access, and adequate free space. Use local storage outside iCloud/synced
Desktop or Documents. Routine background builds do not need the owner to operate
the keyboard; provisioning, access prompts and new-feature visual review may.

Run these commands from an existing clone of `kevinrhaas/custom`. They create a
separate checkout and do not reset or overwrite the current working tree:

```sh
git fetch origin dev
build_sha=$(gh run list --repo kevinrhaas/custom \
  --workflow chicago-4d-check.yml --branch dev --event push --status success \
  --limit 1 --json headSha --jq '.[0].headSha')
test -n "$build_sha" && test "$build_sha" != null || exit 1
git merge-base --is-ancestor "$build_sha" origin/dev || exit 1
printf 'Building validated dev commit: %s\nCurrent dev tip: ' "$build_sha"
git rev-parse origin/dev
build_root="$HOME/Chicago4D/releases/$(date -u +%Y%m%dT%H%M%SZ)-$build_sha"
mkdir -p "$build_root"
git worktree add --detach "$build_root/source" "$build_sha"
```

If no successful run is available, stop and investigate; do not silently build an
unvalidated tip. For an explicitly selected revision, obtain its successful gate
receipt and use its full SHA. Save the gate URL with the release notes. Do not
promote `main` as part of building a dev preview.

## 2. Build a fresh app

Continue in the same shell, retaining the variables above:

```sh
python3 "$build_root/source/chicago/4d/renderers/unreal/build_mac.py" \
  --engine '/Users/Shared/Epic Games/UE_5.8' \
  --project-dir "$build_root/project" \
  --archive-dir "$build_root/package"
```

Both output directories must be new. The script builds the editor module, imports
the pinned GLBs/sidecars, verifies the scene, and cooks/packages the app. It writes
step logs and `verification.json` in `project/Scripts`, plus `build-receipt.json`
in `package`. On failure retain those logs and the previous working app/release;
use fresh directories for a retry. This avoids the prototype's stale cached imports
and does not yet implement T-1358 incremental asset updates/retirement.

## 3. Test before replacing or publishing

```sh
app="$build_root/package/Mac/Chicago4D.app"
"$app/Contents/MacOS/Chicago4D" -ChicagoWalkTest -RenderOffScreen \
  -unattended -nosound \
  "-ini:Input:[/Script/Engine.InputSettings]:DefaultViewportMouseCaptureMode=NoCapture,[/Script/Engine.InputSettings]:DefaultViewportMouseLockMode=DoNotLock,[/Script/Engine.InputSettings]:bCaptureMouseOnLaunch=False" \
  > "$build_root/walk.log" 2>&1
python3 -c 'import pathlib,sys; s=pathlib.Path(sys.argv[1]).read_text(); assert "CHICAGO_WALK_TEST_RESULT PASS" in s' "$build_root/walk.log"
codesign --verify --deep --strict "$app"
```

The `-ini:Input` argument is not optional: without it an off-screen run takes the real mouse of
whoever is at the Mac. `walk_slice_app.py` passes it, and fails a run that took the mouse or came
to the front all the same.

Inspect the per-second movement readings as well as PASS. This is a short
spawn-route test, not a complete town test. Compare newly changed locations against
the web app at the **same source revision, date and quality preset**: building
bases/doors, fence orientation, street/bridge grades, flora and relevant UI flows.
Record screenshots and normal-walking routes. Do not use ghost/fly/teleport movement
as collision evidence. Do not interrupt an owner's running app or grab their input
for background tests. Replace an installed app only after it is closed, preserving
a backup until the new build has passed.

## 4. Package and publish a downloadable preview

```sh
zip_path="$build_root/Chicago1835-Mac-$build_sha.zip"
ditto -c -k --sequesterRsrc --keepParent "$app" "$zip_path"
ditto -x -k "$zip_path" "$build_root/extraction-check"
codesign --verify --deep --strict "$build_root/extraction-check/Chicago4D.app"
(cd "$build_root" && shasum -a 256 "$(basename "$zip_path")" > SHA256SUMS.txt)
```

Write `release-notes.md` inside `build_root` with the full source SHA/gate URL,
engine/SDK/architecture, changed features, exact coverage and omissions, test
results, controls, signing status and known issues. Retain the scene verification,
walk log and receipt. Sanitize local paths or other sensitive values before attaching
logs. The current app is locally signed, **not Developer ID signed/notarized**;
a download may be blocked by macOS. Do not tell users to disable Gatekeeper.
Broad public distribution still needs signing/notarization and a second-Mac test.

When the release notes and checks are complete, use GitHub Releases (already in use):

```sh
release_tag="chicago1835-mac-$build_sha"
gh release create "$release_tag" "$zip_path" "$build_root/SHA256SUMS.txt" \
  "$build_root/package/build-receipt.json" \
  --repo kevinrhaas/custom --target "$build_sha" --draft --prerelease \
  --title "Chicago 1835 Mac preview — $build_sha" \
  --notes-file "$build_root/release-notes.md"
```

Check the draft's assets and notes. Download its ZIP/checksum into a new directory
with `gh release download`, verify `shasum -a 256 -c SHA256SUMS.txt`, and repeat the
extraction/signature check. Then publish the reviewed draft:

```sh
gh release edit "$release_tag" --repo kevinrhaas/custom --draft=false
```

Use a new tag for different bits; never overwrite an existing published release.
Keep at least the previous tested release available. Rollback means downloading
that known-good ZIP, not moving an immutable tag. GitHub prereleases are separate
from the website's dev/main promotion and from server streaming deployment.

## Execution and future work

T-1357 provides regular
portable source bundles ([SCENE-BUNDLE.md](SCENE-BUNDLE.md): packer and verifier
shipped as T-2067, scheduled publication is T-2068); T-1358 consumes them with safe incremental updates. Those
are separate contracts. Adding a schedule or build runner is not already done by
writing this document. Workflow changes go through an owner-visible PR, and an
engine-equipped runner must prove its capabilities before a held ticket is opened.
See [the queue programme](../../tickets/T-1356-epic-chicago-4d-unreal-asset-delivery-renderer-p.md)
by ticket id if its generated filename changes; [PARITY.md](PARITY.md) maps feature work.
