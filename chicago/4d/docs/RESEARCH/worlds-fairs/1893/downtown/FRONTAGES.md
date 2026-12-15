# State Street and the downtown street walls, July 1893

From Congress, look north at the east side of State for the Leiter store. Follow State to Monroe for the Palmer House and on to Washington for the older Marshall Field store. At Randolph, Central Music Hall faces the much taller Masonic Temple. Cross to the west sidewalk to see the Temple’s arched entrance. From Adams walk east to Michigan for the Pullman tower.

## What the guide establishes

[Rand McNally’s 1893 guide](https://archive.org/details/randmcnallycosbi00lawr) supplies the names, corners, storeys and most dimensions in the [64 individual readings](frontages.csv). The [source record](../../../../../data/sources/rand_mcnally_1893_downtown_views.json) identifies the edition and scanned pages. The keyed views are illustrations. They support comparisons of silhouettes and the presence of shop rows. They provide no measured window spacing.

| Printed pages | Reading and decision |
| --- | --- |
| 22–24 and 162–163 | View 23 gives the corner turret on Owings and the broad elevations of Great Northern and Temple Court. The guide counts fourteen floors at Owings, whereas the earlier atlas marks twelve. The guide takes precedence. |
| 30–32 and 54–56 | The Pullman block stands southwest of Adams and Michigan. Its northwest tower rises to 162 ft above the 125 ft office and apartment block. The Leland, Richelieu and Victoria stand along Michigan between Jackson and Van Buren. |
| 46–48 and 53–55 | The nine-storey Palmer House had an elaborate State front and connections to Wabash. The model represents the main hotel volume only. The Fair occupies its principal Dearborn corner. Its separate outbuildings remain unresolved. |
| 48, 61–62 and 83–84 | The Hartford office tower replaces Hawley at the Madison corner. The Windsor and Saratoga face Dearborn. A canopy projects above McVicker’s Madison entrance. The exact shape and width of the theatre are conjectural. |
| 54–56 | The circular hall and lantern of the Chicago Fire Cyclorama follow view 55 and atlas section 9. The 120 by 180 ft lot and 60 ft height come from the guide. A low rectangular street range and two-stage roof are interpretations. The neighboring Athletic Association building is shown with its exterior following the 1892 fire. The state of repairs on July 1 is unresolved. |
| 64–66 and 152 | Siegel, Cooper & Co. occupied the eight-storey Leiter store. Its long Bedford stone front reached from Congress to Van Buren. The alley behind remains open between this store and Richardson. |
| 69 and 107 | The Dairy Kitchen occupied five floors northwest of Madison and State. Lyon & Healy’s illuminated shop was northwest of Monroe and State. Both identities are named in the model. Their lot boundaries and the height of Lyon & Healy remain conjectural. Page 107 describes a hundred display windows along the west side of State, without an address for each shop. |
| 124–128 and 139 | [View 125](https://archive.org/details/randmcnallycosbi00lawr/page/125/mode/2up) shows the Masonic Temple opposite Central Music Hall, the two Field stores and the Columbus Memorial. The Temple’s granite entrance, long window ranks, pitched upper stage and dormers follow this view. The guide’s forty-foot arch is interpreted as a span. The Memorial has a bronze lower trim and projected bays. A proposed illuminated globe and the future Public Library are omitted. |
| 148–150 | [View 149](https://archive.org/details/randmcnallycosbi00lawr/page/149/mode/2up) shows the Tremont, Bay State, Unity and offices facing Dearborn. The guide locates Unity partway to Washington. Its exact offset is inferred. |

This evidence supports the scene year. It does not establish that every tenant was open or that each photographed or advertised detail appeared on July 1. The 1873 Schlesinger & Mayer store retains the older stone front. No later Loop tracks, replacement department stores, occupants or operating lights are derived from these descriptions.

## Atlas and directories

Of 445 fronts, 64 come from the guide register. Another 60 have names in the [secondary register](directory.csv). These include buildings labeled on the atlas and individual businesses tied to historic street numbers. The other 321 have generic street labels. The reconstruction uses the following independent controls.

* The [Greeley–Carlson atlas of 1891–1892](https://dc.library.northwestern.edu/items/bb118ea9-6fbc-4fe5-a335-f68710ed5c8f), courtesy of Northwestern University Libraries, shows numbered lots, alleys, storey marks and some named buildings. Sections 34 and 32 cover Dearborn to State. Sections 5 and 9 continue east. This earlier street evidence was accessible for all the study blocks. No downtown Sanborn sheet was verified for this pass.
* The [1893 Blue Book](https://archive.org/details/chicagobluebooko1893chic) lists public halls and buildings, then individual commercial addresses under the Ladies’ Shopping Guide. The [1892 telephone directory](https://archive.org/details/chicagotelephone1892chic) independently locates firms and hotels. In total 43 of the named records use a directory. The dated directories help locate a business within a block. Their entries may refer to tenants on upper floors. No resident or subscriber list is reproduced.
* The Blue Book places McVicker’s at 78–84 Madison. It lists Ayer’s at 166–172 State and Traynor at 182. On Wabash the guide gives a longer range for Kimball Hall than the Blue Book. The hall uses the guide dimensions. The telephone directory locates Mandel Brothers at 123 State and Lyon & Healy at the Monroe corner and 162 State. All are pre-renumbering addresses.
* At Jackson, the atlas depicts only the northern part of the Monadnock block. The guide describes a 420 by 70 ft, sixteen-storey building extending through to Van Buren, dated 1891–93. The model fits that exterior to the registered block. Its southern state of completion is inferred. The [building history](https://chicagology.com/goldenage/goldenage131/) also separates the 1891 and 1893 halves. The model simplifies the two elevations and makes no claim about occupation of the southern offices by July 1.
* At Congress, the guide’s first entry on p. 64 places the eleven-storey Auditorium Extension on the southwest corner of Michigan. The earlier Michigan Avenue Hotel is excluded. See the [1892 reports](https://chicagology.com/goldenage/goldenage232/) and the guide’s account of the four-storey south wing. The hotel follows the last registered Michigan segment beyond Congress. The tunnel and any later expansion remain unmodeled.

## Registration and liberties

The compiler uses the [registered street grid](street_centerlines.geojson). The world axes are local east and north in metres. Within a block the working axes run east and south. Bilinear interpolation follows the four registered intersections. The carriageway remains clear with reconstructed reservations of 13 m from State’s centreline and 11 m elsewhere. The narrow seams between lots separate wall surfaces. These placements are estimates.

Reported dimensions do not always fit the period registration. The readings retain feet, converted at 0.3048 m per foot. Where the nominal lengths conflict, the continuous street frontage takes precedence.

* Central Music Hall and the old Field store divide the Randolph–Washington block in proportion to 125 and 260 ft. The guide gives 340 ft of combined Washington frontage. The model fills the registered distance between State and Wabash and assigns 61% to the older store from view 125. The division is approximate.
* The Palmer and Leader fronts divide their block in proportion to 275 and 140 ft. The Leland, Richelieu and Victoria share the Michigan frontage in proportion to 160, 125 and 102 ft. The 402 ft Leiter front fills the distance between the two street reservations.
* Missing or uncertain guide heights use a 4.5 m ground storey and 3.65 m for each upper floor. The reconstruction uses simplified rectangular roofs, party walls and service elevations. Signs identify period tenants. Letterforms, awnings, glazing, sash counts, colours, gable details, depth and trim are interpretations.
* The [street wall register](street_walls.csv) identifies each block by west and north street and atlas section. “Dearborn west” denotes the western sidewalk where the study cuts off before Clark. Rows contain approximate successive bay endpoints as percentages, floor counts and occasional keys from the secondary register. The code `46:4 53:0 100:5` assigns four floors to the first 46 percent, reserves an interval and assigns five floors from 53 percent onward. Zero reserves space for a keyed building or a gap. Read west and east sides north to south, north and south sides west to east. The percentages group nearby lots. Widths and storeys between clear markings are inferred from their neighbors.
* Guide buildings take precedence. The compiler clips remaining intervals against occupied ground and suppresses fragments under 4.6 m wide. It fills avenue edges first, 22 m deep, then cross-street edges 20 m deep. Estimated row height in metres is 3.73 times floor count plus one. The Commerce district west of Dearborn is limited to a 36 m strip by the terrain edge. The Commercial Hotel therefore has a shortened rear. The federal building farther west at Adams would exceed the terrain, so its forecourt is left open. The library reserve facing Michigan and the terminal approach near Congress remain clear.
* The rectangular masses simplify service courts, roof forms and through lots. This is a street-level base. Buildings outside the grid, interior spaces, exact party walls, lettering, signs at unidentified shops and most alley buildings remain unresolved.

## Repeating the checks

Run from `chicago/4d`.

```sh
python3 tools/build_fair_context_1893_downtown.py --check
node tools/test_downtown_fronts_1893.mjs
node tools/test_downtown_transit_1893.mjs
```

The compiler checks every plan against terrain bounds, mapped water, the full street bands and neighboring lots in its block. The renderer test checks Full and Light geometry, confidence, heights, material coordinates, map footprints, and a pick on all 445 roofs. Separate rays check the Congress approach and the State intersections at Randolph and Monroe. The [transport check](TRANSIT.md) walks 5,014 m along both sides of State and Wabash with the integrated districts and streetcars loaded.
