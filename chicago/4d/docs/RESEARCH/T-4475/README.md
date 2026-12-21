# Three entrances from the street · T-4475

The scene date is **8 October 1871**. These comparisons cover the individual buildings at walking height. Left is the incoming model, right the revision. Both use the same eye and light. Desktop uses the Full web model at 760 × 650 pixels per picture. Phone uses the Light web model at 390 × 844. Both comparisons load the compressed files supplied to the publisher, with Meshopt and the scene’s KTX2 texture loader. [Before web hashes](before-web.sha256) · [After web hashes](after-web.sha256). The pictures isolate the building on level grade. Street trees, neighbours and people are outside this test.

The plate comparisons use the three original solved cameras and the Full master models. Follow the plate links to see the source picture at left and the revised Full model at right. Those comparisons retain the overcast light. The closer street views use oblique light to expose projection and shadow. This lighting test supplies no evidence about weather on the scene date.

## Grace Episcopal Church on Wabash Avenue

[Plate and Full model](../photo-match/grace_episcopal_church_1871/andreas_p411-side-by-side.jpg) · [Desktop comparison](grace-desktop.jpg) · [Phone comparison](grace-phone.jpg)

[Andreas, vol. 2, p. 411](../../../data/sources/andreas_1885_v2_grace_church_plate.json) shows a deep pointed entrance with several orders of shafts, a large wheel of tracery and a smaller light higher in the gable. The engraving appeared in 1885. Its proportions are approximate. The positions of the rose, porch and tower follow the existing solve. The portal depth, shaft diameters, number of radial bars and hub profile are reconstructed.

## Haven School on Wabash Avenue

[Plate and Full model](../photo-match/haven_school_1871/andreas_p107-side-by-side.jpg) · [Desktop comparison](haven-desktop.jpg) · [Phone comparison](haven-phone.jpg)

[Andreas, vol. 2, p. 107](../../../data/sources/andreas_1885_v2_haven_school_plate.json) depicts the pre-fire school in an 1885 engraving. The hood casts a shadow at the doors. Two separate round heads sit over it on each floor. The pavilion rises through the cornice to curved shoulders. A dark return on the right indicates a change of plane. Beyond it the plate shows one front window on each storey and one dormer. The earlier version showed two of each. The small wheel above the name has radial divisions. Their count and the exact position of the stack of windows are reconstructed. The 22 m frontage remains an assumption. The depth of the hood, the amount of setback and the shape between the gable's bends are reconstructions. The print gives no wall colour. The disputed date below the name stays off the model.

## Centenary Methodist Episcopal Church on West Monroe Street

[Plate and Full model](../photo-match/centenary_methodist_church_1871/jevne_almini_p168-side-by-side.jpg) · [Desktop comparison](centenary-desktop.jpg) · [Phone comparison](centenary-phone.jpg)

[Jevne & Almini, Chicago Illustrated, pp. 168–170](../../../data/sources/jevne_almini_1866_centenary_plate.json) supplies the 1867 lithograph and Sheahan's description of the 76 by 118 ft building, its triple entrance and “Gothic quadruple mullion window”. The plate predates the scene by four years. It supports the divisions of the upper window and the transoms above the three doors. The small patterns and exact recess depths are reconstructed. The foreshortening of the west side and the turret's partial obstruction of the sign remain as previously accepted. Second Baptist across Monroe is loaded with the comparison group. Its frontage is not visible at the right edge in this view.

## Repeating the checks

Run from `chicago/4d` with the earlier masters and web models under `$BASE/assets/`. For the incoming version use the three buildings at `7b52e27e00`, verified against [the six original hashes](before.sha256). Set `PW_EXECUTABLE` to the Chromium binary if using a system browser. The street script writes the six JPEGs alongside itself.

```sh
ids=grace_episcopal_church_1871,haven_school_1871,centenary_methodist_church_1871
python3 generators/landmark_1871_emit.py --only "$ids"
python3 generators/landmark_1871_emit.py --only "$ids" --check
sha256sum --check docs/RESEARCH/T-4475/after.sha256
files=$(awk "{print \$2}" docs/RESEARCH/T-4475/after.sha256 | sed "s@assets/gltf/@@" | paste -sd, -)
bash tools/web_derivatives.sh --only "$files"
sha256sum --check docs/RESEARCH/T-4475/after-web.sha256
for site in grace haven centenary
do
  node docs/RESEARCH/T-4475/street.mjs "$BASE" "$PWD" "$site"
done
node tools/photo_match.mjs data/reference_views/grace_episcopal_church_1871/andreas_p411.json
node tools/photo_match.mjs data/reference_views/haven_school_1871/andreas_p107.json
node tools/photo_match.mjs data/reference_views/centenary_methodist_church_1871/jevne_almini_p168.json
```

Each eye is 1.65 m above grade. In the model's local east and north axes the Grace eye is (2, −19), Haven (6, −28) and Centenary (4, −22), in metres. The comparison script records the aim and fields of view.
