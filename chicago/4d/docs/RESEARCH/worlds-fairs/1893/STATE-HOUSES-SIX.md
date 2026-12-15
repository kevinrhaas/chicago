# Seven state buildings at the 1893 fair

The ground points follow the registered Union News plan. The elevations and ornament come primarily from the 1893 [Shepp photographs](https://archive.org/details/sheppsworldsfair00shep_0). The links below open the individual scans. William E. Cameron’s [The World’s Fair](https://archive.org/details/worldsfairbeingp00will), State Buildings chapter, supplies material descriptions and entrance orientations. The plan sometimes differs from the dimensions in print. The models fit the existing lots.

- [North Dakota, page 413](https://archive.org/download/sheppsworldsfair00shep_0/page/413.jpg). The stepped terrace, crossed railing, round bays and arched second-floor windows follow the photograph. The photograph takes priority over Cameron’s account of brick gables. The original approach points to the short side of the registered lot, so the facade is compressed. The wheat sheaves are simplified.
- [Ohio, page 415](https://archive.org/download/sheppsworldsfair00shep_0/page/415.jpg). Cameron places the curved portico on the east with eight columns. The three rear walls enclose an open court. A shallow covered gallery is inferred. The stepped monument carries six small bronze figures and Cornelia above. Their poses and position on the forecourt are estimates.
- [Rhode Island, page 423](https://archive.org/download/sheppsworldsfair00shep_0/page/423.jpg). The photograph shows a rounded front, tall columns, broad stairs and urns on the balustrade. Cameron identifies the western front and four columns at each end. The small eastern projection is treated as the rear porch. Its design is inferred.
- [South Dakota, page 425](https://archive.org/download/sheppsworldsfair00shep_0/page/425.jpg). The curved name follows the balcony and colored stone arches frame pairs of windows. Cameron gives the east side for the main entrance and describes cement worked like masonry, an iron roof and zinc brackets. The rear bays and low raised roof are approximate.
- [Vermont, page 433](https://archive.org/download/sheppsworldsfair00shep_0/page/433.jpg). A low colonnade between tall pedestals looks through to a fountain, four caryatids and an arched fanlight. The front stair reaches the marble court. The figures are simplified and the depth of the court and fountain design are estimated.
- [West Virginia, page 443](https://archive.org/download/sheppsworldsfair00shep_0/page/443.jpg). The portico, narrow upper loggia, return verandas and broad steps use the western approach. One curved end appears in the image. Its opposite is mirrored. The state arms use an approximate relief.
- [Wisconsin, page 445](https://archive.org/download/sheppsworldsfair00shep_0/page/445.jpg). Cameron describes matching east and west fronts, brownstone below pressed brick, and a shingled upper floor. The image supplies the turrets, projecting window bays, open loggia and pediment. Both approaches lead under the porch. The ends are simplified.

The unseen elevations, exact heights, small statuary, heraldry, flag markings, colors, stair dimensions and short walk connections are reconstructed. Entrances end outside closed rooms.

## Verification

Run `node tools/test_state_houses_six_1893.mjs` from the 4D directory. In both detail levels the test checks the Three.js batches, roof picking, original footprints, wind attributes where present, finite triangles, drawn steps, paved approaches, ascent and descent. The walker uses the 1893 terrain and nearby district footprints. The checks do not benchmark browser or mobile rendering.

| Building | Full triangles | Light triangles | Flights |
|---|---:|---:|---:|
| North Dakota | 2,752 | 995 | 1 |
| Ohio | 5,310 | 2,542 | 1 |
| Rhode Island | 4,636 | 1,765 | 3 |
| South Dakota | 4,628 | 1,341 | 1 |
| Vermont | 2,369 | 1,128 | 1 |
| West Virginia | 6,001 | 2,004 | 1 |
| Wisconsin | 6,472 | 2,236 | 2 |
