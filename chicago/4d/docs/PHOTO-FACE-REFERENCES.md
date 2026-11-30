# Photographs for face matching

Use the same six-view input target for supplied photos and reconstructed turnarounds.
Sarah Grey's owner-reviewed four-view mapping is the current visual benchmark. Keep the
person's identity and expression consistent between views; more real views improve the
fit and texture coverage, rather than guaranteeing a perfect likeness.

[Six-view illustrated template](https://github.com/kevinrhaas/chicago-evidence/blob/250e918/evidence/photo-skin-eyes-T-3836-T-3839/face-matching-reference-template.png)
(synthetic example, generated at the owner's request, 28 November 2026).

| File | View | What it supplies |
| --- | --- | --- |
| `front.jpg` | Straight front, eye level | Eyes, brows, nose width, mouth and facial proportions |
| `left-45.jpg` | Left three-quarter | Left cheek, nose projection, jaw and temple |
| `left-90.jpg` | True left profile | Left silhouette, ear and hairline |
| `right-45.jpg` | Right three-quarter | Right cheek, nose projection, jaw and temple |
| `right-90.jpg` | True right profile | Right silhouette, ear and hairline |
| `rear.jpg` | Straight rear | Back of head, ears, hair and upper neck |

Left and right name the visible side of the subject. Front and both profiles are the
most useful minimum; rear helps the complete head and hair. A separate `smile.jpg`,
showing the same person's teeth, is optional. Keep the main six views relaxed, eyes
open and mouth gently closed; a smile changes the fit of the lips, cheeks and lids.

Keep camera height, distance, zoom, lighting and framing fixed. Include the entire head,
ears, jaw and upper neck with some margin. Prefer original individual images at least
2000 pixels tall, even diffuse light and a plain background. Avoid wide-angle close-ups,
filters, heavy shadows, hats and jewellery obscuring the face. Glasses can be removed
for the fitting set and supplied separately for the character's accessory. Tie hair
back to reveal the outline; include extra hair views if the worn style differs.

For historical sources, retain the original scan and its provenance. A generated side
or rear view is a reconstructed estimate, not another historical source. Keep that
lineage explicit, compare every generated view back to the real reference, and do not
claim unseen features or colour in a monochrome image are attested. Reference outputs
for the app use a period head/neck presentation rather than modern clothes/backgrounds.

Dorothy and Alice’s revised curated references use this six-view approach (T-3848),
with generated period derivatives and separate reconstructed period spectacles for Alice.
The full-head bake defaults to eyelids containing skin (`lid_skin: true`); the iris
and sclera belong on the separate eye surfaces. Check the result with open eyes and
during a natural blink. A face photograph must not paint another eye onto the lid.
Run `python3 tools/photo_people.py` for the coverage and intake page, or use
`photo_face.py --views FOLDER --source SOURCE --age YEARS --model MODEL --dry-run`
with the six filenames above. A prepared six-view sheet uses `--sheet SHEET --layout six`.
See [PHOTO-FACES.md](PHOTO-FACES.md) for validation, reuse of reviewed marks and limits.
Physical-GPU crowd timing is tracked in T-3857; it is not established by an import.
