# Eleven crossings in Jackson Park

The [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) connects the paths across both canals and the lagoons. In the original 5,949 × 4,338 image the channel north of the Basin, the southern arm and the island chain are distinct. The registration has a 7.31 m RMS error. We can identify the paths at each end more reliably than the location of an individual pier.

The measurements below describe the reconstruction. The first column of numbers gives the shortest distance between the two path ends. The second gives the portion of that line inside the 1893 water mask, before any offset. Both are in metres.

| Crossing | Path gap | Over water |
| --- | ---: | ---: |
| North Canal, north of Electricity | 45.52 | 41.46 |
| Electricity to Manufactures by the Basin | 44.01 | 38.75 |
| Machinery to Agriculture | 52.85 | 48.21 |
| Sixtieth Street to Wooded Island | 31.57 | 28.10 |
| Rose Garden | 26.21 | 23.90 |
| Southern approach by Hunters’ Camp | 92.73 | 90.06 |
| Ho-o-den to Fisheries | 67.47 | 61.98 |
| Fisheries east | 48.77 | 41.21 |
| Fisheries south | 39.97 | 35.06 |
| Marine Café | 23.87 | 18.69 |
| Illinois and Brazil | 33.86 | 30.89 |

## Reading the photographs

In Arnold and Higinbotham’s *Official Views*, [plate 18](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_18) shows Agriculture beyond a low arching bridge with a larger central opening and a pale balustrade. This is the model for the three canal crossings. [Plate 46](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_46), looking east from the Woman’s Building, and [plate 53](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_53) at Fisheries inform the open latticework and raised approaches in the north.

The photographs support the two families of spans. Assigning them to individual crossings beyond the photographed sites is an inference. Widths, arches, heights, piers, finishes, lamp spacing and step counts are estimates. The views establish the fair-season appearance. They cannot establish each crossing’s precise condition on July 1.

## Fitting the banks

`data/traces/fairgrounds/1893/crossings.json` pairs the named approaches in the two walking surveys. The compiler extends each axis onto high ground at both ends. A 2 m southward adjustment at Machinery keeps the side rail away from the fountain. Four paths meet abutments at an angle. Short flights of steps connect these paths to the sides of the deck at Illinois, the Marine Café, Ho-o-den and the south Fisheries crossing.

The southern island approach crosses a small intervening patch of land on the map. That patch is partly underwater in this terrain. The model uses a continuous three-span crossing until the shore and hut can be located with greater confidence. All eleven crossings preserve the existing water mask.

## Verification

Run `node tools/test_court_walk_1893.mjs` from `chicago/4d`. In each detail setting the test walks every bridge in both directions from dry ground and again from a bend back on each mapped approach. It also checks the side rails, compares 41 raycasts per span with the walker's surface and makes a continuous round trip from Sixtieth Street past Ho-o-den and Fisheries to the Marine Café. The original dry-bank walk to the Water Gate remains a separate test.
