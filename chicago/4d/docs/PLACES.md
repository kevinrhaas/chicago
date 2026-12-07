# Places and MatterPak imports

Places uses the launcher's account, settings, device check and controller setup.

The launch page's top-bar Places link is hidden (owner, 2026-12-07, T-4101): the
link stays in `portal/index.html` with `hidden`, Places still publishes and opens
at `/places/`, and its own page keeps the Years link back. Remove `hidden` to show it.

The walkthrough uses the same sign-in, Navigator, profile and controls as the years.
General preferences such as appearance, text size, units, camera, movement and
graphics are shared on the same origin. The viewer uses the account's existing
cloud-save configuration when enabled. It displays a floor map in scan
coordinates and keeps visitors on the scanned walkable surface.

The first published place is Matterport's Wine Store sample. Chicago 4D's owner
confirmed public sharing of this sample on 2 December 2026. The [MatterPak archive](https://static.matterport.com/misc/matterpak_JUEtVPHg3Ud.zip)
and its SHA-256 are recorded with the package. Publish a place only when its
source record documents permission to distribute the mesh and imagery.

## Import a new place

Run from `chicago/4d` with Python 3.11+, Pillow and Blender 4.3+. The command
uses the same pinned KTX tools as the existing web texture pipeline. It can run
as a local background job or as a CPU job with the archive on its input volume
and the package directory on its output volume.

```sh
python3 tools/places/import_matterpak.py /path/to/MatterPak.zip \
  --slug wine-store --title "Wine Store" --keep-blend --spawn 1.1 -1.7 270 \
  --meshopt --ktx-quality 128 --split-desktop \
  --source-url https://static.matterport.com/misc/matterpak_JUEtVPHg3Ud.zip \
  --output /path/to/place-packages/wine-store
```

The importer reads the OBJ, its material libraries and their referenced maps.
It keeps their UVs and the captured lighting. It builds a walk grid for one
connected floor, with wall and furniture clearance. Review the starting view
and walk the aisles after import. If a model needs a different entrance, add
`--spawn EAST NORTH BEARING` in the scan's local metres and degrees. Multi-floor
routing and hand-corrected collision are outside this first converter.

| Package file | Role |
| --- | --- |
| `place.blend` | Optional editable master with the original maps packed |
| `place-original.glb` | Portable master with the original color-map bytes and UVs |
| `place.glb` | Web walkthrough with KTX2 textures up to 2K for a compatible GPU |
| `place-mobile.glb` | Smaller JPEG textures for phones or GPUs without compressed textures |
| `place.json` | Title, source credit, archive SHA-256, license, entrance and collision grid |
| `thumbnail.webp` | Optional launcher image from the scan, supplied after review |

`--skip-ktx2` builds the portable master and the JPEG web tier without a
KTX installation. `--mobile-texture-size` adjusts the JPEG limit, which is
512 pixels by default. For the released Wine Store, `--meshopt` uses the pinned glTF Transform CLI to
compress the geometry, and `--ktx-quality 128` reduces download size while
keeping all 62 color maps at 2K in the desktop package. `--split-desktop`
allows smaller repository uploads. The publisher verifies and joins the pieces
into one browser GLB. Input archives and
masters stay outside the published site.

## Preview and publish

The normal publish makes `/places/` and `/4d/places/` using the renderer
under `/4d/walk/`. A place opens at `/places/<slug>/`. The nested entry
also works under `/4d/dev/places/` on the Chicago 4D dev preview. On the
published tree, `node tools/test_places.mjs --browser` exercises the Wine
Store route and shared controls on desktop and a touch viewport.

For local evaluation, start with the normal published tree and point the Places
publisher at the completed package directory. Serve the site on loopback.
`--private-preview` is for a local review of assets with pending permissions.

```sh
node tools/write_places.mjs ../../site/4d --imports /path/to/place-packages --private-preview
python3 -m http.server 8766 --bind 127.0.0.1 --directory ../../site
```

At `/places/`, choose the scan. Add `?signin=preview` to exercise the sign-in
interface on localhost without changing a live account. A public package needs
a documented permission supplied with the importer's `--license` option and
reviewed as part of the normal release. The default publisher reads eligible
packages from `places/packages`. The same publisher also accepts an approved
package folder mounted by a build job.
