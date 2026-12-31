# Cow: what was changed (T-4628)

The town's cow is a derivative of "Cow" by Josué Boisvert (CC BY 4.0; `ATTRIBUTION.md`). The original
file is kept beside this note, unchanged. `tools/bake_cow_model.py` reads it and writes
`renderers/web/js/town-animals-cow-model.js`; nothing is edited by hand, and
`python3 tools/bake_cow_model.py --check` fails if the module is not what the tool writes from the
recorded source.

Changes made to the author's model:

1. **Surface only.** The mesh's positions and triangles are used. Its three texture images (the
   hide, a black-and-white dairy coat) are not shipped: the town paints each cow's coat itself, in
   the short-horn's reds, roans and red-and-whites of Allen's 1868 account. The hide image is read
   once, to find where the model's own eyes, udder and muzzle are.
2. **Welded.** Points the source repeats along its texture seams are joined: 2,451 points and
   4,898 triangles in one piece.
3. **Scaled and placed.** Uniformly scaled so that she is 2.45 m from nose to rump, which puts her
   withers at 1.32 m (Allen's short-horn milch cow, Plate 21), standing on the ground at y 0 with
   her nose toward +z.
4. **Tail hung.** The model carries its tail out behind; it is swung in under its root to hang
   toward the hock, as in Allen's plate, so the cow keeps to the length the town laid for her.
5. **Rigged for the town's animals.** Every point is given a part (body, neck and head, each leg,
   tail) and weights for the layer's own vertex rig (the swing of a leg from the shoulder or hip,
   the fold at knee and hock, the bend of neck and tail). The author's model has no skeleton or
   animation; the walk, the grazing head, the tail and lying down are the project's.
6. **Tones.** Hooves, udder, muzzle and the tail's switch are marked for the layer's coat shader.
7. **A far body.** The same surface with its points clustered on a 17 cm grid (legs and tail
   finer): 486 points, 968 triangles.
8. **Horns and eyes** are not the author's: the short incurved horns of Allen's plate and two dark
   eyes are added by `renderers/web/js/town-animals-1871.js` at the poll and at the eyes' places
   the bake reports.

The derivative keeps the author's credit and the CC BY 4.0 notice. It is not evidence of any 1871
animal.
