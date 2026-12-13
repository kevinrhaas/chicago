# 1871 photographed surfaces (CC0)

T-3951 (the owner, 2026-12-01: "Like better surfaces on everything"). Thirteen material sets
derived from CC0 1.0 photo-scans on [Poly Haven](https://polyhaven.com) and
[ambientCG](https://ambientcg.com), built by `tools/photo_1871_textures.py` from the 1K JPG
originals kept outside the repository (the evidence folder 1871-perfect-2026-12-01/T-3951;
each `material.json` records every original's SHA-256). `python3 tools/photo_1871_textures.py
--check` re-derives nothing; it checks every file here against `manifest.json`.

| set | role in 1871 | one tile | source |
|---|---|---|---|
| `brick_common` | Chicago common brick: soft-burnt, uneven, lime mortar (the city's walls, side and party walls) | 1.4 m | https://polyhaven.com/a/red_brick |
| `brick_pressed` | pressed brick fronts: hard, dark, fine joints | 1.0 m | https://polyhaven.com/a/red_brick_03 |
| `limestone_ashlar` | Athens (Joliet) limestone, 'Athens marble', dressed ashlar as new-cut | 3.0 m | https://polyhaven.com/a/sandstone_blocks_08 |
| `limestone_ashlar_pale` | the same Athens stone a few seasons up, paler and less saturated: the Court House's buff ashlar (T-4168) | 3.0 m | https://polyhaven.com/a/sandstone_blocks_08 |
| `limestone_sooted` | the same stone after a decade of soft-coal smoke: streaked and darkened | 3.0 m | https://polyhaven.com/a/large_sandstone_blocks |
| `clapboard_painted` | painted lapped weatherboard (clapboard), seven boards to the tile at about 0.11 m | 0.8 m | https://ambientcg.com/view?id=WoodSiding009 |
| `boards_weathered` | unpainted vertical boards gone grey: sheds, barns, board fences and the plank walks | 2.0 m | https://polyhaven.com/a/weathered_planks |
| `siding_weathered` | unpainted lapped siding gone grey and brown | 1.57 m | https://polyhaven.com/a/weathered_plank_siding |
| `shingle_wood` | weathered sawn wood shingles (the source names them slates; they are split wood) | 3.0 m | https://polyhaven.com/a/roof_slates_02 |
| `slate` | slate in rectangular courses | 1.25 m | https://ambientcg.com/view?id=RoofingTiles003 |
| `tar_gravel` | a flat roof's tar and gravel (the source is a bitumen sheet) | 20.0 m | https://polyhaven.com/a/bitumen |
| `cast_iron_paint` | painted cast iron: a pale paint coat chipped and rust-spotted at its edges | 1.0 m | https://ambientcg.com/view?id=PaintedMetal012 |
| `boulders` | boulder pavement: rounded lake boulders set in sand | 2.4 m | https://polyhaven.com/a/cobblestone_floor_03 |
| `dirt` | dry trodden street dirt | 1.3 m | https://polyhaven.com/a/brown_mud_dry |

Each set holds `<id>_basecolor.jpg` (1024 px sRGB, desaturated and toned as its
`material.json` says), `<id>_normal_gl.jpg` (1024 px, OpenGL +Y) and `<id>_roughness.jpg`
(512 px). Who reads them:

- `generators/city_context_emit.py` builds the generic city's facade atlas (`kit.glb`) from
  the brick, clapboard, stone and weathered-board walls and the slate, shingle and tar roofs,
  and the detail ring's fronts from `brick_pressed`, `limestone_ashlar` and
  `clapboard_painted` (FRONT_WALLS).
- `detail/` is published (`tools/publish.sh` copies it to `data/textures/photo_1871_cc0/detail/`):
  `wood_detail.jpg`, `dirt_detail.jpg` and `stone_detail.jpg` are grey high-pass tiles the
  street surfaces multiply over their painted tiles (`street-surfaces-1871.js`), and
  `surfaces_strip.jpg` stacks eleven 512 px grey layers that `photo-surfaces-1871.js` lays over
  the landmark massings and their working grounds: brick, stone, clapboard, boards, shingle,
  slate, painted iron and dirt from the scans above, then the project's own trodden cinders,
  made ground and limestone riprap from `assets/textures/prairie_1904_rail` (T-2478, procedural,
  no photograph in them).

These are modern photographs of modern surfaces, used as a finish. They are evidence of
nothing in 1871 Chicago; which surface each wall, roof and ground wears, its scale, its tone
and its soot are this project's reconstruction (L-1871-photo-surfaces-3951).
