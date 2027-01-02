# LaSalle Street and the blocks west of Dearborn, July 1893

Stand at the head of LaSalle with the Board of Trade behind you. The Rookery and the Home Insurance Building rise on the right, the Insurance Exchange and the Woman's Temple on the left, and City Hall closes the view beyond Washington. The district now runs west to Franklin Street and holds the five places asked for on this side of Dearborn: the Rookery, the Montauk Block, the Woman's Temple, City Hall with the County Building, and the Whitechapel Club.

## Ground and river

The terrain keeps its four metre lattice and grows by 113 columns, from E 650 to E 198. All 438,360 older heights are unchanged. `registration/prairie/check_shore.py` still checks the first 160,680 by their original hash.

West of Dearborn no street grade has been read. The fourteen grades at State, Wabash and Michigan are carried on, which puts LaSalle about 4.2 m in the scene's height, or a little over 14 ft above city datum.

The banks go on from the old western end at E 599. The north bank holds the ends of the surveyed north side streets and the channel keeps the 65 m of the 1871 plan. The LaSalle Street tunnel and the bridges at Clark and Wells are not drawn.

## Streets

[`street_centerlines_west.geojson`](street_centerlines_west.geojson) is made by [`registration/west/derive_west.py`](registration/west/derive_west.py). The 1871 scene draws the city's surviving centre lines under their period names. They are moved by one offset and nothing is scaled or turned.

| | |
| --- | --- |
| Offset | 2.66 m east, 1.92 m north |
| Fitted at | eight Dearborn crossings, Lake to Van Buren |
| Error | 4.37 m RMS, 5.4 m at worst |
| Left out | South Water, where the 1892 sheet stands 25 m north of the survey |

The older district keeps its own 1892 lines, so each cross street bends a little between Dearborn and Clark to join the two. The difference at South Water is let out over three blocks.

The fit can be checked against measured lots that had no part in it.

| Measured | Feet | In the scene |
| --- | --- | --- |
| The City Hall block, LaSalle to Clark | 320 | 328 |
| The same, Washington to Randolph | 380 | 381 |
| LaSalle to Fifth, Washington to Madison | 320 by 380 | 317 by 385 |
| The Phenix Building's Jackson front, Clark to Pacific Avenue | 217 | 213 |
| The Rookery, Adams to Quincy | 177 | 172 |

LaSalle stopped at Jackson in 1893, where the Board of Trade closed it. Pacific Avenue follows the line the 1871 plan calls Griswold Street, carried one block north. Custom House Place is drawn 3.7 m west of its survey line so that it clears the Monadnock.

## The five measured buildings

Each keeps its own frame from `data/city_places_1893`. `tools/downtown_west_1893.py` lays the corner on the lot line.

| Building | Corner |
| --- | --- |
| Rookery | southeast corner of LaSalle and Adams |
| Woman's Temple | southwest corner of LaSalle and Monroe |
| City Hall and County Building | centred in its block |
| Montauk Block | 63.62 m west of the Dearborn lot corner, in line with the First National Bank |
| Whitechapel Club | 43.3 m west and 54.65 m north of the corner of LaSalle and Madison, on Calhoun Place |

The Dearborn fronts built earlier are all kept. The First National Bank's own 96 ft leaves the 24 ft passage open beside the Montauk, so nothing had to be cut. Its cornice stays at the guide's 100 ft, a little under the 33 m the Montauk pictures suggest.

## The buildings around them

[`west_frontages.csv`](west_frontages.csv) lists 74 buildings. Sizes, storeys and materials come from [Rand McNally's guide of 1893](https://archive.org/details/randmcnallycosbi00lawr), the pages named in each row. Where the guide gives no height, 4.5 m and 3.65 m a storey are used. A high basement is counted as a storey where the pictures or the printed height call for it.

Some readings need care.

- The guide gives the Teutonic Building ten storeys on one page and thirteen on another. Ten agrees with its 130 ft.
- The Union Building at LaSalle and Washington was about to come down for the Stock Exchange. Whether it still stood on July 1 is open.
- The Board of Trade's tower is 322 ft in the guide. The height of the main walls is not given and is drawn at 120 ft.
- Kinsley's, the Hotel Brevoort, the Calumet and the Rand McNally building are placed along their blocks by house number.

Everything else is a conjectural business block. Lot widths of 24 to 60 ft, three to seven storeys and the kind of front follow the street: produce houses on South Water, offices on LaSalle, lofts and works on Fifth and Franklin, shops on Clark. None of these fronts is evidence of a business. The choice is fixed by the block's name, so the scene compiles the same way every time.

South of Van Buren only the Van Buren Street Station is drawn. Franklin is the western edge.

## Cost

Triangles drawn in one frame on a phone at Light, with and without the new blocks:

| View | Without | With |
| --- | --- | --- |
| State Street at the cable tracks | 218,140 | 312,567 |
| LaSalle and Washington | 186,215 | 283,325 |

At Full on a desktop the same two views go from 2,900,153 to 4,184,373 and from 584,567 to 1,881,538, shadows included. About two thirds of that is the five measured buildings.

That is well inside what a phone carries elsewhere in 1893, so the west fronts are not culled by distance.

## Reproduction

From `chicago/4d`:

```
python3 docs/RESEARCH/worlds-fairs/1893/downtown/registration/west/derive_west.py --check
python3 generators/downtown_1893_emit.py --check
python3 tools/build_fair_context_1893_downtown.py --check
python3 tools/test_downtown_west_1893.py
node tools/test_downtown_west_1893.mjs
```
