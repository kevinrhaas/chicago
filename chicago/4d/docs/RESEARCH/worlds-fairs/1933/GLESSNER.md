# 1800 South Prairie on July 1, 1933

John J. Glessner lived here during the fair. The family moved into H. H. Richardson’s house in December 1887. The first recorded exterior conversion, for the research center in September 1946, changed the stable door, loft and courtyard. The project’s [Prairie Avenue chronology](../../century_progress_1933_prairie_reuse.md), [1923 house account and drawing references](../../glessner_house_1904.md) and [Library of Congress HABS IL-1015](https://www.loc.gov/item/il0118/) support using the pre-conversion exterior in 1933.

## Which details transfer

The [opening and masonry audit](../../glessner_house_v4.md) records the measured stone courses, deep entrances, copper roof junctions, chimneys and window positions. The [photographic review](../../glessner-signoff-T-3140/README.md) includes the Cornell view from around 1887 and HABS 1 and 15. All three show a single opening above the great arch on Eighteenth Street. The Taylor 2135 view published in February 1888 shows the Prairie front, planting strip and street edge. The 1933 garden, leaves, paving seams, shades and lighting are reconstructions. The later paved court and replacement stable doors are excluded. The camera comparisons apply to the earlier model study. There is no simultaneous July 1933 photograph of every face.

The 1933 approach uses the published Light exterior in the existing registered house frame. Its 172 recessed openings include reconstructed heights. Five granite variants retain the gray-greige correction. The model carries limestone trim, a brick courtyard, oak, individual sash panes, a lawn and vines. Roof sheets supply tile texture in this derivative. The front approach leaves both carriage and door openings clear. The 1933 collision outline and grade stay fixed, so the arch remains exterior scenery. Flat terrain can obscure the lowest parts of the descending drive.

## Loading and cost

The 1933 comparison shell stays in the original boot list. The normal inspection switch would load a detailed house at startup and can rebuild the whole building layer. Instead the 1933 module requests the existing Light derivative through the scene loader on approach, within 145 m of the center or 105 m on a low-memory device. Low-memory devices without a supported compressed texture extension retain the shell. Explicit version links, missing textures and failed reads also retain the selected model. A successful approach hides only this house’s shell instances. After 12 seconds beyond 240 m the detail is released. The 1933 loader disables its raw byte cache.

| Existing web file | GLB bytes | Triangles | Decoded geometry bytes | Texture mip pixels |
| --- | ---: | ---: | ---: | ---: |
| Pre-v4 at startup | 25,556 | 1,075 | 42,002 | 0 |
| Light on approach | 15,780,416 | 198,309 | 10,888,076 | 46,836,382 |
| Full for comparison | 46,992,712 | 1,461,257 | 87,679,362 | 88,779,422 |

The approach adds 197,234 visible triangles, 31 mesh primitives and 38 texture sheets. Decoded geometry uses about 10.4 MiB per CPU or GPU copy plus 80,448 bytes of pane attributes. Mip chains at four to eight bits per pixel imply about 22–45 MiB of GPU texture storage, or 179 MiB at uncompressed RGBA8. These estimates exclude transient decoder buffers, texture copies, driver overhead and the retained small shell. There are no new GLBs or startup texture requests. The pavement and planting strip add one mesh.

Run `node tools/test_glessner_1933.mjs` from `chicago/4d`. The test reads the actual Meshopt geometry, exercises the camera transition, picking, disposal and fallback, and substitutes empty textures for the browser KTX2 worker. It does not measure frame time or verify rendered color.
