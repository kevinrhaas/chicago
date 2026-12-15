# Looking north from the fair

The left edge of the [Koss panorama, Library of Congress ds.05672](https://www.loc.gov/pictures/item/2007663371/) shows two different scales of building beyond the 12th Street bridge. The scan at x 90–2170 and y 900–1300 shows the higher crowns below and just left of the skyline label. Between them, the lower roofs form a nearly continuous band. The crowns thin out toward the Field Museum. The first 14 models alone left large holes beneath the high roofs. The additional sites fill part of that lower band, particularly Printers Row, the South Michigan frontage and the center of the Loop. The [Kaufmann & Fabry panorama](https://www.loc.gov/pictures/item/2007663370/) looks across the tracks toward the lake. It cannot independently identify these downtown rooflines.

The [1899 engraving and 1955 photograph of Old St. Mary's](https://chicagology.com/prefire/prefire215/) both show the paired spires and tall nave after the former Plymouth Congregational Church changed hands. The silhouette reuses the 1871 drawing frame, gable heights, transept plan and tower centers at 911 S. Wabash. The church stood until 1970. This was a different site from the church lost in the fire. The 1904 sidecar set has no registered model north of the 1933 terrain edge to adopt here. The blocks predating 1904 below come from independent building records. The entire skyline stays outside the 1933 walking and collision grid.

## Evidence and registration

The City of Chicago data checks used a box from 41.866° to 41.903° N and 87.651° to 87.620° W. [Building Footprints](https://data.cityofchicago.org/resource/syp8-uezg.json) yielded 257 candidate records at least seven stories tall with a year built from 1850 to 1932. Match the building ID to the [Historic Resources Survey](https://data.cityofchicago.org/resource/2u8t-236p.json) and check [Individual Landmarks](https://data.cityofchicago.org/resource/uct4-hrvh.json) where available. For each service the query uses the same filter.

```
within_box(the_geom,41.903,-87.651,41.866,-87.62)
```

The footprint query also requires `year_built between 1850 and 1932 and stories >= 7`. The table preserves differing year, decade and landmark dates as separate observations. For example the Reliance survey gives the 1890s and the landmark entry starts in 1890 despite the footprint inventory's 1914 value. These records support existence by July 1933. They do not settle a single exact completion year. A footprint year alone is unsafe. The 1901 entry for the Bristol at 57 E. Delaware was rejected. Neither a modern apartment tower nor an entire modern footprint is imported.

Project the vertices to EPSG 26916, subtract (447072.7, 4637395.8) and round the center of each bounding box to the nearest meter. Take roughly nine tenths of each plan dimension, trimming further for uneven parcels. The [Board of Trade](https://en.wikipedia.org/wiki/Chicago_Board_of_Trade_Building) uses the northern 1930 portion from landmark L-14. The deep southern expansion dates to 1980. The Tribune keeps its original tower location, omitting the extended modern parcel. The [Roanoke](https://en.wikipedia.org/wiki/Roanoke_Building) had its neighboring tower by 1925. The [Chicago Temple](https://en.wikipedia.org/wiki/Chicago_Temple_Building), [Steuben Club](https://en.wikipedia.org/wiki/Randolph_Tower) and [333 N. Michigan](https://en.wikipedia.org/wiki/333_North_Michigan) give useful height and setback references. No modern signs or rooftop additions are placed.

The fourteen higher-detail silhouettes from RAIL-PHOTOS.md retain the listed period sites. Their updated plan references are Stevens 365860, Blackstone L-18, Congress 834528, Auditorium L-50, Straus 822751, Board of Trade L-14, One North LaSalle L-160, Pittsfield L-167, 35 East Wacker L-195, Carbide and Carbon L-62, Mather L-142, Wrigley L-318, Tribune original tower and Palmolive L-161. Two corrections are particularly visible. The Stevens moves from the edge of Michigan Avenue to the hotel block, and the campanile window bands follow the offset upper stages of the Auditorium and Wrigley buildings.

## Limits of the comparison

The table's final column is the model height. Most are estimated from the recorded story count allowing for a taller ground floor, cornice and visible roof, with interpretation for tower crowns. The color, exact setbacks and lot coverage are estimates. Individual window bays are below the useful resolution from most of the fair. The compact meshes use adjacent surfaces for light and shade. The 1933 panorama shows a denser city than these 79 buildings, particularly where earlier buildings have since vanished. A matching outline in the panorama alone does not establish an individual address.

The test compares the union of horizontal angles occupied at ten meters above grade. The view near the rail yards samples the grouping in the panorama, with no claim to an exact camera solution. This measures skyline continuity before foreground occlusion and haze. Both columns use the corrected primary positions.

| Observer, local east and north | 14 primary buildings | All 79 silhouettes |
| --- | ---: | ---: |
| 1659, −3705 | 12.08° | 23.68° |
| 1891, −2232 | 27.33° | 52.30° |
| 2464, −2288 | 25.00° | 46.15° |
| 1690, −3205 | 15.95° | 26.63° |

## Paired city records

| Building ID | Site | Footprint year | Survey decade | Survey object ID | Landmark and date | Model height, m |
| --- | --- | ---: | ---: | --- | --- | ---: |
| 369520 | Lightner Building | 1904 | 1900 | 125629 |   | 30 |
| 814972 | Crane Company Building | 1913 | 1910 | 125630 |   | 40 |
| 367873 | YMCA Hotel | 1915 | 1910 | 118544 |   | 65 |
| 870406 | Lakeside Press Building | 1896 | 1890 | 123946 |   | 31 |
| 814942 | The Franklin Building | 1910 | 1910 | 117829 |   | 46 |
| 814933 | Donohue Building | 1893 | 1880 | 123934 |   | 36 |
| 814916 | Studebaker Building | 1895 | 1890 | 121225 |   | 36 |
| 814911 | Dwight Building | 1911 | 1910 | 123816 |   | 40 |
| 364630 | Harvester Building | 1907 | 1900 | 120428 |   | 49 |
| 814896 | Pontiac Building | 1891 | 1890 | 120200 |   | 53 |
| 814894 | The Terminal Building | 1892 | 1890 | 120396 |   | 50 |
| 814892 | Morton Building | 1896 | 1890 | 117977 |   | 42 |
| 814856 | Arthur Dixon Building | 1908 | 1900 | 124187 |   | 40 |
| 814852 | Vogue Building | 1908 | 1900 | 120728 |   | 36 |
| 362038 | Old Colony Building | 1894 | 1890 | 118252 | L-155 1894 | 65 |
| 868404 | Telegraph Building | 1914 | 1910 | 124507 |   | 66 |
| 814824 | Fisher Building | 1906 | 1890 | 120397 | L- 94 1896 | 78 |
| 360441 | Monadnock Block | 1891 | 1890 | 117978 | L-148 1889-93 | 66 |
| 360459 | Chicago Engineers Club | 1912 | 1910 | 121849 |   | 26 |
| 814809 | Standard Club | 1926 | 1920 | 123935 |   | 37 |
| 815090 | Union League Club of Chicago | 1926 | 1920 | 118045 |   | 77 |
| 360610 | Brooks Building | 1910 | 1900 | 122332 | L- 56 1910 | 44 |
| 358653 | Steger Building | 1910 | 1900 | 118759 | L-328 1909-10 | 72 |
| 814761 | Lytton Building | 1913 | 1910 | 122363 |   | 73 |
| 258603 | Railway Exchange | 1904 | 1900 | 120430 |   | 69 |
| 814750 | McClurg Building | 1894 | 1890 | 118903 |   | 38 |
| 358774 | Rookery Building | 1886 | 1880 | 121856 | L-156 1885-88 | 55 |
| 358766 | Bankers Building | 1927 | 1920 | 118210 | L-403 1927 | 145 |
| 358801 | Continental and Commercial National Bank Building | 1914 | 1910 | 122931 | L-250 1914 | 78 |
| 358735 | Century Building | 1915 | 1910 | 125614 | L-396 1915-16 | 57 |
| 358356 | 300 West Adams Street Office Building | 1927 | 1920 | 124761 | L-276 1927 | 44 |
| 814688 | Midland Club | 1927 | 1920 | 124802 |   | 77 |
| 814680 | Commercial National Bank Building | 1907 | 1900 | 118215 | L-337 1907 | 76 |
| 358289 | Marquette Building | 1895 | 1890 | 118046 | L-140 1895 | 63 |
| 357799 | People’s Gas Light & Coke Building | 1908 | 1910 | 120431 |   | 81 |
| 814667 | Palmer House Hotel | 1927 | 1920 | 122430 | L- 35 1925-27 | 91 |
| 881849 | Illinois Athletic Club | 1906 | 1900 | 121060 |   | 54 |
| 814621 | Champlain Building | 1902 | 1900 | 121879 |   | 50 |
| 814619 | University Club of Chicago | 1908 | 1900 | 119643 |   | 63 |
| 814597 | Gage Group | 1898 | 1890 | 120432 | L- 98 1899-1900 | 47 |
| 815036 | Silversmiths Building | 1896 | 1890 | 122298 |   | 38 |
| 868399 | Roanoke Building and Tower | 1919 | 1910 | 123262 | L-252 1915,1922 | 138 |
| 355637 | Civic Opera Building | 1929 | 1920 | 118478 | L- 72 1927-29 | 166 |
| 355670 | Chicago Daily News Building | 1929 | 1920 | 118719 |   | 99 |
| 355586 | Chicago Temple Building | 1924 | 1920 | 121850 |   | 173 |
| 355584 | The Conway Building | 1915 | 1910 | 122072 |   | 83 |
| 355588 | Foreman National Bank Building | 1928 | 1920 | 121857 |   | 138 |
| 355623 | Franklin Exchange Building | 1915 | 1910 | 123857 |   | 63 |
| 868623 | Marshall Field Men’s Store | 1913 | 1910 | 122300 |   | 88 |
| 355497 | Michigan Blvd Building | 1916 | 1910 | 117954 |   | 76 |
| 814516 | Reliance Building | 1914 | 1890 | 123947 | L-175 1890 | 62 |
| 354383 | Marshall Field and Company Building | 1914 | 1890 | 118558 | L-141 1892 | 60 |
| 837879 | City Hall-County Building | 1911 | 1900 | 121858 | L- 71 1905-08 | 66 |
| 814415 | Steuben Club Building | 1929 | 1920 | 118364 | L-218 1929 | 141 |
| 814395 | Oriental Theatre | 1926 | 1920 | 117287 |   | 80 |
| 352770 | Old Dearborn Bank Building | 1928 | 1920 | 125051 | L-157 1928 | 86 |
| 352805 | Trustees System Service Building | 1930 | 1920 | 118365 | L- 03 1929-30 | 105 |
| 352495 | LaSalle-Wacker Building | 1930 | 1930 | 119708 |   | 156 |
| 352271 | Chicago Motor Club Building | 1928 | 1920 | 123286 | L-312 1928 | 56 |
| 352220 | Old Republic Building | 1925 | 1910 | 125635 | L-296 1924 | 85 |
| 868606 | 333 North Michigan Building | 1927 | 1920 | 122319 | L-197 1928 | 121 |
| 351612 | London Guarantee Building | 1923 | 1920 | 117955 | L-134 1922-23 | 89 |
| 339927 | Allerton Hotel | 1926 | 1920 | 119966 | L- 45 1922 | 110 |
| 880975 | Woman's Athletic Club | 1931 | 1920 | 125089 | L-213 1928 | 34 |
