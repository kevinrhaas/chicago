# Prepare and use a photographic face

The photo tool fits an adult head and bakes its skin once. The app imports the finished
`.chicagoface.json` file and draws it on its existing body, skeleton and animations. Original
photographs stay with the person preparing them. A phone does not run the Python fitter.

## One command and one page

From `chicago/4d`, with the fitting dependencies and official landmark model installed:

```sh
python3 tools/photo_template.py --serve --model /path/to/face_landmarker.task
```

Open the local URL printed by the command. Choose six separate images, or a six-view sheet.
For a labelled sheet, select each view and drag its rectangle around the picture, leaving
titles and borders outside. Include the whole head, ears and upper neck. Use the same
diffuse light, eye-level camera and relaxed expression. Original views around 2000 pixels
tall are preferable to a small contact sheet. The tool retains their original hashes and
does not enlarge small source panels while preparing the working sheet.

Choose the body calibration and reference age, and state whether the front shows an open
smile. An unflagged open mouth is refused, so teeth are not painted onto resting lips.
State which views were photographed and which were reconstructed. For generated views,
retain the original photograph and its SHA-256 lineage. If only a generated sheet is supplied,
the page records that sheet as its source; it cannot establish an unavailable original's hash.

Own photographs can be prepared privately. Historical images must name an existing project
source whose rights authorize texture reuse. The permission control never changes that source
record. Unseen generated angles and colour reconstructed from monochrome remain liberties.

The local page reports a running job while fitting and baking, then downloads the finished
file. It is a loopback service on the operator's computer, protected against unrelated page
requests; it is not a hosted processing service. Fitting is substantial offline work: the
verified six-view Dorothy example took 287.31 seconds and peaked at 6.33 GiB of preparation
RAM on this machine. Allow that headroom on the preparation computer. Those are not app
rendering or GPU-memory figures.

Dependencies are Python, NumPy, SciPy, Pillow and MediaPipe, plus the repository's committed
body/variation assets. Install them in an isolated Python environment. Linux may also need
its OpenGL ES runtime libraries. The official Apache-2.0 model used here is:

`https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`

Its verified SHA-256 is `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff`.
No AI-service key or paid API is required. `--serve` checks dependencies before opening a job.

## Review and apply in the app

1. Open Settings → You → Edit your person → Face, then import the fitted file.
2. Choose a matching body style. A file never changes body style for you or silently replaces
   the face already selected when validation fails.
3. Preview front, both sides, the back and the face up close. Check the eyes, lid edges and
   mouth in the real 3D preview. **Use face** applies it; choosing a library face restores the
   ordinary age, complexion and eye controls.
4. Check it in the desired detail setting. The visitor keeps that year's period outfit in
   1812, 1835, 1871 and 1904. The new 1871 choices reuse the existing town's working clothes
   and basque/bustle day dress, including their seasonal dress records (L-wardrobe-1871).

The fitted images remain in IndexedDB on this device. The existing account choice can carry
only the package ID, so another device needs the same file imported again. Missing bytes show
a re-import notice and a normal face rather than a broken model. The local vault admits four
files and 32 MiB of file bytes; it does not silently evict a selected face. Remove an unused
file in the Face panel when it is full.

Settings → You → **Preview face in town** can apply the selected file to an eligible unnamed
adult, or create one deliberate unnamed preview extra in front of the visitor. This is local
to this device and this visit. Named historical residents and existing owners are refused.
Restore returns the original appearance or removes the extra. Changing the visitor or detail
setting also restores it. Closing the panel leaves it visible for the visit; a reload does
not create a global claim or reassign a different person. Shared claims and cross-device photo
storage need a separate ownership service and are not part of this local preview.

## Repeatable command input

The same producer accepts a reference JSON file:

```sh
python3 tools/photo_template.py --reference reference.json --dry-run
python3 tools/photo_template.py --reference reference.json \
    --model /path/to/face_landmarker.task --out me.chicagoface.json --review fit-review.json
```

For six photographed originals, a minimal reference is:

```json
{
  "label": "My face",
  "sex": "female",
  "reference_age": 30,
  "mouth": "shut",
  "source": {
    "source_id": "private-own-photos",
    "citation": "My own photographs, supplied for my character.",
    "url": "",
    "rights": "own_photos"
  },
  "views": [
    {"view":"front", "file":"front.jpg", "kind":"observed"},
    {"view":"left45", "file":"left-45.jpg", "kind":"observed"},
    {"view":"left", "file":"left-90.jpg", "kind":"observed"},
    {"view":"right45", "file":"right-45.jpg", "kind":"observed"},
    {"view":"right", "file":"right-90.jpg", "kind":"observed"},
    {"view":"back", "file":"rear.jpg", "kind":"observed"}
  ]
}
```

Paths are relative to the reference JSON. A sheet uses the same file on each view and an
explicit `crop_px: [x0,y0,x1,y1]`, after EXIF orientation. Reconstructed views also require
`derived_from` source hashes. `clothing_below_px` can exclude clothing beneath a reviewed
source boundary. The dry run validates originals, crops and rights without fitting or changing
assets. An existing output is retained unless `--overwrite` is explicit, and a failed fit
does not replace it.

To reproduce a committed reviewed face as a portable file:

```sh
python3 tools/photo_template.py --export-person pa1904_grey_mrs_w_l \
    --out sarah-reviewed.chicagoface.json
```

This is a reviewed export, not a new fit or a statement that the stand-in is Sarah Grey.
It transfers fitted head/skin calibration, projected hair, iris and supported smile/teeth
data. It does not transfer a person's identity, outfit or external accessories.

For a public historical resident, continue to use the exact-person/year workflow in
[PHOTO-FACES.md](PHOTO-FACES.md). Both paths use the shared head model and likeness baker.
The personal-file importer does not overwrite historical source, portrait, fit or skin records.

## What the file and renderer guarantee

The envelope holds an exact manifest string, its SHA-256, and at most six hashed JPEG/PNG
derivatives. The importer verifies actual image decoding and dimensions before a storage
transaction. It accepts bounded existing face values, five optional reviewed head/body-prior
values and the existing skin layout; no mesh, rig, script, shader or remote asset URL is accepted.
The contract is [photo_template.schema.json](../data/humans/photo_template.schema.json).
Absent head/body-prior values are zero, as in the offline fit. The renderer adds the
calibration body’s recorded bias and uses neutral carriage, so a different preview identity
does not add random neck or lower-head changes. Your chosen height remains yours.

Full uses image edges at most 1024 pixels, Balanced 512, Light 256. Only the active tier's skin
and optional front map are activated. Imported Light maps are not halved again on a phone.
Actor-owned head geometry and skin materials retire with their leases; source buffers belonging
to other people remain intact. Stale image loads and retries cannot resurrect retired textures.
This bounds added resources; it is not a physical-GPU frame-time qualification.

Automatic fitting currently solves frontal geometry. The side views improve photographic
coverage, but accurate depth still needs profile fitting and review. A detector retry may read
a tighter crop of the **same** side photograph and maps every landmark back into that original;
it never substitutes the other side. The quality record states these operations and fit limits.
Hair projection is an approximation on the shared head, and imported files omit fine subdivision.
The result is a reviewable likeness rather than a promise of a perfect reconstruction.

Liberty: **L-photo-template-3931**. Physical-GPU crowd timing remains **T-3857**.
