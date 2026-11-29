# Reviewed Charles coat parent inputs

These two CC0-1.0 files retain the exact existing near MASTER inputs named by
`data/humans/materials/charles-coat-woven-v1.json`. Their reviewed parent revision
is `fc5a52b6cab3eed78e2db5864aa811dff5df2795`; provenance and rights are recorded
beside the original paths in that revision's `assets/LICENSES.md`.

The [PR lap for T-3740 and the tree refinement group](https://github.com/kevinrhaas/chicago/actions/runs/46168146885)
could not rebuild its material registration in a fresh blobless checkout: the
historical MASTER blobs were absent while the active files held their reviewed
coat derivatives. Retaining these original inputs makes checkout materialize the
same Git blob objects the unchanged offline verifier already requires. Existing
parent-tree membership, byte length, SHA-1 and SHA-256 checks still apply.

| File | Bytes | Git blob | SHA-256 |
| --- | ---: | --- | --- |
| nelson_charles_1904_coachman.lod0.glb | 8494684 | 6aa04aabd160b18a8e86da56d569c4ec899355f8 | cebfe41a82d2e4a1a9a4b4843ad232a25b7635b0aae99b66822aecf771056726 |
| nelson_charles_1904_coachman.lod1.glb | 7612636 | fa60d9d1e1c58302cccd430af96dfbd001fffc8d | fb7ae160f4759d24c43d8e4caed401267757fbcf1f1c53f0239835ebf6ae7fc3 |

The original paths are `assets/humans/` followed by each filename above. This
research directory is outside the published runtime payload. It contains existing
reviewed inputs, with their original reconstruction status and CC0 provenance.
