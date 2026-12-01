# CC0 photo-scanned ground sets (ambientCG)

Four 2K material sets from [ambientCG](https://ambientcg.com), released under
CC0 1.0 (public domain dedication). Downloaded 2026-11-30 with the owner's approval
for the Unreal target only (T-3907): `renderers/unreal/web_slice/` lays them on the
ground in world space, tinted to the colour the web renderer bakes for that ground.
The web renderer does not read them and `tools/publish.sh` does not copy them.

| set | role | span used | source |
|---|---|---|---|
| Grass004 | grass in the ground (where the web's ground is green) | 2.5 m | https://ambientcg.com/view?id=Grass004 |
| Grass005 | mown lawns and parkways | 2.0 m | https://ambientcg.com/view?id=Grass005 |
| Ground080 | bare ground before 1850 (sandy town ground) | 2.0 m | https://ambientcg.com/view?id=Ground080 |
| Ground102 | bare ground from 1850 (packed dirt) | 2.0 m | https://ambientcg.com/view?id=Ground102 |

Each folder holds `_basecolor.jpg` and `_normal_dx.jpg` (re-encoded from the 2K JPG set)
and `_orm.jpg` (R ambient occlusion, G roughness, B metallic 0), with `material.json`
recording the source, the SHA-1 of each source map and what was derived. They are modern
photographs of modern ground: a surface finish, not evidence of what 1835 or 1904 looked
like. The spans are a reconstructed scale choice.
