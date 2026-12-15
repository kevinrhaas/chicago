# Earlier Prairie Avenue exteriors in July 1933

The fair scene uses the 1933 context list for names, dates and evidence. Only rows selected by the historical compiler and present in both reuse lists are drawn. A house appearing in the 1904 scene alone does not establish its presence in July 1933. The street address and the existence of a building at that address can have stronger evidence than its exact exterior.

## Evidence and placement

The 1904 sidecars supply the origin, bearing, occupied polygon, principal floor, number of storeys, roof type and measured bay axes. The published exterior models preserve the earlier shapes, masonry, trim and roof detail. Their continued appearance in July 1933 is a reconstruction. The 1933 Inspect record gives each house’s evidence and known changes of use. No resident lists, characters, interiors, history cards or planting layouts are imported from 1904.

For example, the [Prairie Avenue district marker](../../../../data/sources/hmdb_prairie_lost_houses_2000_2100.json) records later losses on the 2000 and 2100 blocks. The [1934 advertisement](https://archive.org/details/per_chicago-daily-tribune_1934-02-08_93_34/page/n25/mode/1up) offers a 30-room building at 2035 near the fair. [Walker Evans’s later photograph](../../../../data/sources/walker_evans_1946_2033_prairie_otis.json) confirms its neighbor at 2033 in 1946 but cannot date the surrounding vacancies. [Wolfe House Movers](https://www.wolfehousebuildingmovers.com/project/rees-house-chicago/) documents moving Rees House up Prairie Avenue in 2014. Its fair placement uses the original address at 2110.

Each lot starts as a compact exterior with a raised basement where appropriate, window bays, stone trim, door, stoop and roof. Window spacing where incomplete, chimney, dormer, yard and cornice treatments at this distance are approximations. The coach house plan follows its nonrectangular polygon. The earlier house models carry earth, cinders and some boundary details. Trees belong to the separate fair landscape. There is no evidence here that a particular 1904 tree survived three decades.

## Walking and loading

The compiler reads horizontal stone triangles directly from the uncompressed master. It accepts a flight only when a continuous tread sequence reaches a landing. Flared stairs use the narrow common strip. At Dent the flight runs north to the porch. The Goodman and Dent outside landings sit below the main floor. The same walking surfaces remain when the detailed exterior loads. Steps end at the exterior. The registered house footprint continues to block entry.

The nearest candidates can request the published GLB within 150 m, or 105 m at Light or on a low-memory device. The renderer limits requests in flight to two or one respectively, and limits attached houses to six or three. An 18 m preference for attached or pending houses reduces swaps at parcel boundaries. A house beyond the outer margin of 55 m returns to its simpler exterior after eight seconds, or sooner if a nearer survivor needs the slot. An incomplete asset, incorrect model or phase, or stale response cannot replace a visible house. Inspection, routing and collisions remain attached to the 1933 lot. Roof, masonry and normal maps are the published assets. Brick bond and authored wear use the same inputs as the earlier models. Their display confidence reflects reconstruction for 1933.

Run `node tools/test_adopt_1933.mjs`. The test compares the published GLBs with their registered footprints, checks step heights against both representations and walks each flight both ways. It checks late, stale and mismatched responses and inspects the model’s material bindings. It uses placeholder textures solely for the CPU geometry test, leaving browser KTX2 decoding and visual approval to the app review.

## From the public sidewalk to the garden gate

The registered 1904 models carry their private paving to the property line. The 1933 public sidewalk follows the avenue at a different setback. At review 37 approaches on Prairie and Calumet ended in a strip of lawn 2.63 to 3.33 metres wide. Their connections add about 108 metres of flagstones. The July paving pattern, joints and material are inferred. The short walks follow the property axes and stop at the garden openings. They do not establish that a gate was open to the public.

The [compiler](../../../../tools/prairie_fronts_1933.py) measures the low stone edges at the setback in each earlier entrance specification. Each optional `walk` stores local depth, both edges along the frontage and height above the model base in metres. The [links](../../../../renderers/web/js/prairie-links-1933.js) project these edges toward the facing avenue, including at the 18th and 20th Street corners. At Jones, 1834 Prairie, the entrance through the wall lies nearly nine metres north of the stair axis. At Dent, 1823 Prairie, the private path turns toward the side of the porch. A straight continuation from the stairs would miss both openings.

The short private path on each simplified exterior disappears when its detailed model takes over. The outer crossing stays in the curb mesh. The adoption test samples the join on the two exteriors and the paving at five points, checks both sidewalk corners and walks the crossing in both directions in Full and Light.

The street view at [1808 and 1812 Prairie](SOUTH-SIDE.md) exposed two more gaps. [Keith and Wheeler](KEITH.md) share a separate frame. Their walks follow the widths and heights of the last private stones in that frame. Both terminate at the same public sidewalk as the other 37. The [stair test](../../../../tools/test_keith_1933.mjs) now begins and ends on the sidewalk at each house.
