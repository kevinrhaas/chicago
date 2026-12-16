# Service alleys and coach houses on July 1, 1893

The 1893 downtown scene adds 99 rear buildings along seven stretches of alley between Sixteenth and Twenty-second, plus the private stable at 1811 Prairie. The main houses and their front steps retain the placements described in [Prairie Avenue](PRAIRIE-STREETS.md). The alley buildings are reconstructed context. A visitor can approach the doors from grade, and the walls close the interiors.

## Which buildings belong here?

The [Greeley–Carlson Second Atlas, volume 1, 1891–92](https://dc.library.northwestern.edu/items/bb118ea9-6fbc-4fe5-a335-f68710ed5c8f) shows a series of crossed outlines marked 2S, typically facing another such row across the alley. See section 16 in the [north crop](https://iiif.dc.library.northwestern.edu/iiif/3/e1861be5-0426-40ff-9f52-ddc009249bcf/0,0,4350,6800/3000,/0/default.jpg) and [south crop](https://iiif.dc.library.northwestern.edu/iiif/3/e1861be5-0426-40ff-9f52-ddc009249bcf/0,6800,4350,5550/3000,/0/default.jpg), courtesy of Northwestern University Libraries. The trace in `data/traces/fairgrounds/1893/prairie-yards.json` records the two end ordinates, approximate depth, and pink or yellow construction color of each selected range. The model interprets these as two-storey brick or frame coach houses. Continued use and survival into July are inferred. An outline sometimes spans several lots. Its limits govern the model even where the division of the loft or the tenancy is uncertain.

| Between avenues | Cross streets | West side | East side | Printed width |
|---|---|---:|---:|---:|
| Indiana and Prairie | 16th to 18th | 11 | 12 | 20 ft |
| Indiana and Prairie | 18th to 20th | 10 | 11 | 24 ft |
| Prairie and Calumet | South of the bend to 20th | 5 | 3 | 20 ft |
| Indiana and Prairie | 20th to 21st | 6 | 5 | 20 ft |
| Prairie and Calumet | 20th to 21st | 10 | 6 | 20 ft |
| Indiana and Prairie | 21st to 22nd | 3 | 7 | 18 ft |
| Prairie and Calumet | 21st to 22nd | 5 | 5 | 18 ft |

Glessner already has a service range on Eighteenth. The trace omits that corner, detached buildings set well in from the line, the lots against the railway, and the uncertain continuation of the alley around the bend near Calumet. No later garage labels, addresses or residents were assigned to the 99 buildings.

## 1811 Prairie

The stable behind the Ames house has evidence on both sides of the target date. Compare the crossed outline behind 1811 on the north crop with the [1891 reproduction](https://chicagology.com/chicagostreets/prairieavenue/) and the [April 16, 1904 Tribune rental advertisement](https://archive.org/details/per_chicago-daily-tribune_1904-04-16_63_92/page/n9/mode/1up), which lists a “2 story stable.” The crossed outline lies roughly 38–46 m behind the street line. The later Sanborn outline is approximately 37–46 m back. The geometry uses the 9 by 9.75 m rectangle registered for `coleman_ames_house_1811_prairie_coach_house`. The 1911 one-and-a-half-storey garage description cannot resolve whether the stable had changed or whether the loft was counted differently.

## Reusing the later survey

The [registered Prairie grid](../../../prairie_1904_street_grid.md) derives the alleys from [Sanborn, Chicago volume 3, 1911](https://www.loc.gov/item/sanborn01790_020/), sheets 20, 28 and 35. The seven widths agree with the earlier map. Each side is fitted separately between the earlier block limits and the later alley endpoints. On the curved block only the southern straight section is common enough to use. The fits yield about 0.30 m per reading pixel. Corner jogs have been simplified to rectangles. For clearance the walls are set back 25 cm and leave 15 cm at each gable. Neither measurement is a survey of gaps between buildings.

As a check, compare each of the 99 outlines with all 96 registered 1904 `*_coach_house.json` main polygons, using intersection area divided by union area in local metres. For 67 the best overlap is at least 0.50, including the ranges behind 1628 and 1638 Prairie with ratios above 0.83. The check excludes the direct reuse at 1811. The registrations share alley lines, so agreement supports the spacing without proving the same building stood in both years.

The 1904 programme's `k12_coach_house.json` supplies reconstructed storey heights, roof pitch, carriage clearances, shutter and sash dimensions, hinge positions, hoist sizes and yard paving thickness. Paired carriage doors, arched brick heads, loft hatches, the shallow wheel tracks, two-metre work aprons, colors and roof forms are interpretations. Deep ranges use a level deck above the roof slopes. No automobile equipment or roof ventilators are included.

Run `python3 tools/test_prairie_loans.py` for the surveyed clearances and `node tools/test_prairie_loans.mjs --stairs` for door picks, model fallback and stair travel. From Twenty-first looking north between Prairie and Calumet, the two contrasting rows can be inspected together. The private stable is visible from the southeast behind 1811.
