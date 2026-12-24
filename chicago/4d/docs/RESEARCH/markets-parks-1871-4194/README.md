# T-4194 — 1871 markets, cemeteries, skating halls and ship yards

`build.py --write` writes the records below; `--probe` prints the ground each one stands on. The liberty
for everything here is `L-1871-markets-parks-4194` (docs/LIBERTIES.md). Pictures: `tools/markets_parks_shots_1871.mjs`.

## Built

| item | id | where (local E, N) | evidence |
|---|---|---|---|
| M1 West Market Hall (1850, bell tower, police station at its west end) | structure `west_market_hall_1871` | centre (-555.8, -250.8), mid-street in Randolph | Fulton-Randolph designation report (2015) pp. 4, 8; Palmatary 1857; Andreas vol. 2 |
| M2 the Haymarket: Randolph widened Desplaines to Halsted | street `haymarket_west_randolph_1871` (city_1871_emit.py `WIDENED_STREETS`), 13 wagons `haymarket_stand_1871_01..13` | E -520.8 to -788.9 | designation report p. 9; `randolph_width.json` (OSM, modern cross-check only) |
| M2 the wagons' hay loads | `load` on each `haymarket_stand_1871_*` row, drawn by `parked-transport.js` as stage-props `load_hay` (Full and Light) | on each wagon's bed | designation report p. 9 (the city's hay market by an 1860 ordinance); the heap is reconstructed |
| M2 the city weigher's hay scales (wagon platform and scale house) | structure `haymarket_hay_scales_1871` | (-633.2, -247.5) to (-628.9, -242.9), just west of Union Street on the north row's line | Council Proceedings 1868-69, 24 Aug 1868, pp. 182-183; 1869-70, 4 Apr 1870; 1870-71, 15 May 1871; 1871-72 (the 1872 hay ordinance) |
| M3 Couch tomb (1858) and its iron railing | structure `couch_tomb_1871`, landmarks `couch_tomb_railing_{north,south,west,east}_1871` | (549.2, 2933.2) | Chicago Park District; HMDB 10664 and Northwestern "Hidden Truths" photographs (check_required: cross-check only) |
| M3 the name COUCH on the tomb's attic block (raised letters in a sunk panel) | the tomb's `lettered` board `couch`, sheet `data/landmarks/sheets/couch_tomb_1871.json` (`tools/paint_landmark_sheets.py`, kind `carved`) | the attic's north front | Burley's Commons photographs of 2020 (`commons_burley_couch_tomb_2020`, CC BY-SA 4.0, reference only); L-1871-couch-lettering-4194 |
| M3 Catholic Cemetery (Dearborn to the lake, north of Schiller) | park record `catholic_cemetery_1871` (parks-1871-3985/build.py), structure `catholic_cemetery_1871` (graves) | polygon from (673, 2346) to (910, 2700) | Andreas vol. 2 (Clarke residence "fronting the Catholic Cemetery"); Mitchell 1870; the graves' lots and markers: Bannos, Hidden Truths (the 1845 plat; the Tribune 1872-76); Pinkerton 1878, pp. 74-85 |
| M4 Ogden's Grove: a wooded picnic and beer grove, board fence, gate and path | park record `ogdens_grove` (parks-1871-3985/build.py), ground `ogdens_grove_ground_1871`, fences `ogdens_grove_fence_*_1871`, 92 trees | NE side of Clybourn Avenue from its tip at Sheffield Avenue and Willow Street (-1232.7, 2993.8) 165 m south-east, back to Bissell Street | Edwards 1871; Abendpost 1891-1903; Spies abstract 1887; Tribune 1875-76; Hollister 1888; the 1871 fire accounts and Andreas (`L-1871-ogdens-grove-4194`) |
| M4 Ogden's Grove Hall and Rinderer's saloon | structure `ogdens_grove_hall_1871` | origin (-1195.65, 2988.3), turned 224.3 degrees, on the Clybourn Avenue front 14 m from Willow Street | Edwards 1871: 'Rinderer Peter, Ogden's Grove Hall and saloon, 415 and 417 Clybourn av.'; form reconstructed |
| M5 Washington Skating Park hall | structure `washington_skating_park_hall_1871` | (-2007.9, -295.8), W. Randolph se. cor. Sheldon | Edwards 1871 directory |
| M6 Doolittle's dry dock | landmark `doolittle_dry_dock_1871`, ground `doolittle_dry_dock_ground_1871` | mouth (38.6, -1228.4) | Edwards 1871; Andreas vol. 2 p. 74 |
| M6 Miller Brothers' ship yard | landmark `miller_bros_ship_yard_1871`, ground `miller_bros_ship_yard_ground_1871` | about (-858.5, 1340) | Edwards 1871; Andreas vol. 2 p. 74 |

The hall stands in the street, so `tools/seat_1871_structures_off_streets.py` refuses to move it and
`tools/lay_horse_railways_1871.py` parts the Randolph Street tracks round it (`ISLANDS`).
The hay scales stand in the street too (refused by name in the same tool), on the market ground between
the north row of wagons and the horse cars' north track: the house's south wall is 1.1 m clear of the car,
the platform on the north row's line and 6 m west of Union Street's kerb line.

## The hay scales: what was searched (2026-12-19)

- **Andreas vol. 2** (the OCR text, every page): no hay scales; the Haymarket not named as such.
- **Edwards' 1871 directory**: a city weigher (P. R. Corcoran, 134 LaSalle) and hay dealers on Market
  Street; no scales at the Haymarket.
- **The Fulton-Randolph designation report** (2015): the street the city's principal market for hay by an
  1860 ordinance (p. 9), and "no hay had been sold in the square since 1875"; weights and measures tested in
  the early market halls (p. 7); no scales.
- **HathiTrust and Chronicling America**: refused this session's fetches (blocked), not read.
- **The Common Council's Proceedings** (Internet Archive OCR, volumes for 1866-67 to 1871-72) — decisive:
  - 1866-67: petitions for and against "the re-establishment of the hay market scales on Randolph street,
    between Desplaines and Halsted streets" (the hay market then on Market Street). Not cited: not needed.
  - 24 August 1868 (pp. 182-183): the hay market moved to West Randolph Street between Desplaines and
    Halsted, "and that the present city weigher's scales and building be removed to the last named place,
    and the city weigher's scales be located on the site of the present scales near Union street", the
    occupancy to end 1 May 1869 (it did not). September and October 1868: private hay scales on the market
    ordered off and Ald. Beebe's motion to let them stay; James P. Shaw's scales on the West Market.
  - 4 April 1870: the City Weigher's letter of 15 March 1870 — "I am required to furnish my own scales,
    office building, fixtures, &c., which altogether have cost me $660".
  - 15 May 1871: the Committee on Markets on "the continued presence of the hay market at its present
    location" on West Randolph Street; 33,740 loads weighed in the year. July 1871: John Hissey's ground at
    Desplaines and Sebor streets to be leased for a new hay market, appraisers appointed. Nothing later
    before the fire.
  - 1871-72: the Randolph Street hay market's ground let to meat dealers (January 1872); the 1872 hay
    ordinance (a load weighed on its wagon, the wagon again empty); the hay market at Desplaines and Sebor
    by October 1872.
- Not found: the scales' size, form or exact place, and the day the market left West Randolph Street. The
  scales stand in the 1871 scene on the May 1871 report and the absence of any move before the fire
  (inferred); their size and form are a common wagon scale's (reconstructed).

## Noted, not built

- **1868 swans**: no swan rig in the animal kit; never drawn from boxes.
- **Wright's Grove** (Clark Street and Diversey Avenue): confirmed past the scene's north edge (the scene ends at N 4350; Fullerton Avenue is about N 4296 and Diversey about N 5100). **Ogden's Grove**: built in round 4, see below.
- **Wabash Avenue Rink**: burned 13 December 1867; no source read confirms it rebuilt or open in 1871.
- **Grand National Skating Park** (State and 23rd): no source read confirms it open in 1871.
- **Bates' dry dock**: only an office address found, not the dock's site.
- Drawn since 2026-12-19: the hay loads and the hay scales, the COUCH lettering (from Burley's photographs; when it was cut is not known) and the cemetery's crosses (see below).
- **Washington Skating Park's ice ground** (researched 2026-12-19, not drawn; `data/exclusions.json`
  `washington_skating_park_ice_ground_1871`). Where it lay is sourced: the Chicago Tribune of 11 November 1862
  (`chicago_tribune_1862_11_11_washington_skating_park`) has the West Side skating park's ground as the whole
  block "bounded by Washington, Sheldon, Randolph, and Ada streets, some 488 feet square, covering nearly five
  acres", to be enclosed, piped, given fire plugs and ditched; the hall stands at its north-west corner. The park was
  kept every winter from 1862-63 to 1866-67 (`chicago_tribune_1863_1867_washington_skating_park_notices`: bands,
  moonlight, masquerades, skates to rent, a refreshment saloon; in summer a balloon ascension, July 1864, and a
  floral festival, May 1866; Andreas: curling on 17 January 1867; a tournament advertised for 11-12 February 1867).
  It is not drawn because nothing shows it kept in 1871:
  - the Internet Archive's full-text search for "Washington Skating Park" finds 75 hits, the Chicago ones all of
    1862-1867, none later;
  - about 340 Tribune issues of December 1867 to February 1871 (every December, January and February the archive
    holds, OCR text) were scanned for "Washington" beside "skating" or "park": none. Their skating columns
    advertise Central Park, the Great National (State and 23rd), Ogden, Great Western (12th near Halsted), Lincoln
    Park, the Franklin and Centre Street park, and the West Side and Wabash Avenue rinks;
  - the covered West Side Rink opened in August 1866 on the next block east, "Randolph, se. cor. Ada" (Andreas;
    Edwards 1871), and is advertised every winter from 1867-68;
  - Edwards 1871 lists WASHINGTON SKATING PARK HALL among the public halls (so the hall stands) but no park.
  Not reachable from here: Chronicling America and HathiTrust (both refuse this machine), Mitchell 1870 (too small a
  scale to show a skating ground). Not found: any 1868-71 atlas, deed or notice of the block. Drawing the block as
  flooded ice (in the winter season) or as an empty fenced ground (in October) would assert a use no source of
  1868-71 gives, so the scene's reconstructed West Side houses stand on the block as on its neighbours. The hall's
  record now carries the ground, the dates and the reason (built 1863 from the Tribune, not 1866).
  If a notice, atlas or deed of 1868-71 shows the park still kept, lay the block inside its building lines
  (about E -2020 to -1895, N -404 to -276) as a park ground of its own kind: bare trodden ground in October and
  ice only where the season layer (`renderers/web/js/season.js`) whitens the ground, clearing the reconstructed
  houses on it.

## The Catholic Cemetery's grave markers (T-4194, 2026-12-19)

The patch of graves was redrawn from what was found about the cemetery itself:

- **Lots.** The cemetery's plat of 27 December 1845 (Archdiocese archives, described by Pamela Bannos,
  *Hidden Truths*, cath_cem_main.html) lays the ground in twenty-foot square lots, in columns with
  north-south alleys five feet wide in the north-west and six feet in the south half, and ten-foot
  thoroughfares. The patch is laid in 6.1 m lots with 1.83 m alleys, two tiers of graves to a lot,
  heads to the west. It stands south of Burton Place, on ground added after the plat, so its layout
  there is carried over (reconstructed).
- **Markers.** Pinkerton (*Criminal Reminiscences and Detective Sketches*, 1878, ch. III, of 1857):
  "everywhere upon the great cenotaph or monument, or upon the most modest of graves, the cross, in
  every manner of design, somber with black paint or bright with fanciful colors, or still white in
  chiseled marble" (pp. 74-75); "the base of the monument above the grave" (p. 82); "a small
  foot-stone ... the graded mound ... the graveled walk" (p. 84); "Mounds, headstones, clumps of
  evergreens" and the fence on the west side (p. 85). Colbert and Chamberlin (p. 267) put "a cheap
  pine head-board" usually at a grave's head in the City Cemetery next door. So the patch now has
  painted wooden crosses (black, white, blue, red, bare pine), white marble crosses on stepped
  bases, headstones, foot-stones, pine head-boards, and in better-off lots a cross on a lettered
  pedestal or an obelisk. The mix and every marker's design and place are this project's
  (`L-1871-markets-parks-4194`); a new marker kind `cross` (styles wood, stone, monument) was added
  to `generators/archetypes/landmark_1871.py`.
- **Extent and removals, rechecked for T-4477.** Burials stopped in 1866. Some families had
  moved their dead to Calvary since 1860 (Bannos, factors/rural/calvary.html). The *Tribune* of
  8 December 1872 still describes “some thirty acres” to be platted “another year.” Its report
  of 3 August 1873 describes the Catholic grounds as future house lots. The exhumations in the
  next paragraph concern the separate City Cemetery. The *Tribune* of 15 August 1876 reports
  removals for building lots on the Catholic ground. These reports leave the number of graves
  occupied in October 1871 unknown. The model shows a sample, with seven lots empty, and the
  wider ground remains unresolved. See [the two cemetery checks](../cemeteries-1871-4477/README.md).
- **Not drawn (first pass):** Pinkerton's arbor vitae and evergreens in the family lots, the graveled
  walks (the alleys were left as grass), lot railings or curbs (no source read describes any here), the
  vault at the plat's centre and the Dearborn Street gateway (both north of the patch, on the 1845
  ground). The walks and the arborvitae were drawn in the finish below. No photograph of the Catholic Cemetery before 1873 was found;
  Andreas vol. 2 says nothing of its markers. Pinkerton's chapter is a detective's tale (Hubin lists
  the book as crime fiction): only its setting is read, and it describes 1857, not 1871.

### The Catholic Cemetery's finish: walks and arborvitae (T-4194, 2026-12-19)

- **Graveled walks.** Pinkerton (p. 84) has a foot-stone fall "from the elevation of the graded mound
  with a sharp crash upon the graveled walk below"; Bannos's reading of the 1845 plat (text only, its
  rights unresolved) gives the alleys between the columns of lots, five and six feet wide, and ten-foot
  main thoroughfares. The patch's four alleys are now a ground of graveled walk
  (`catholic_cemetery_walks_1871` in data/landmarks/research.json, ground kind `gravel_walk`), and the
  middle one is a ten-foot thoroughfare, so the two columns east of it stand 1.22 m further east. Where
  the plat's walks ran south of Burton Place is not known: the plan follows the patch's own lots
  (`L-1871-catholic-cemetery-finish-4194`).
- **Arborvitae.** Pinkerton hid "within a heavy clump of arbor vita ornamenting a family lot" (p. 80) and
  ran past "clumps of evergreens" (p. 85). The tree kit grows an American arborvitae (tree-model.js
  `thuja_occidentalis`, the 1904 front yards' plant), so about three in ten of the lots of families with
  some means keep a clump of one to three, unclipped and 3.5-6 m tall, in a grave's room the lot left
  empty (data/context/1871/catholic_cemetery_evergreens_1871.json, drawn by
  tools/lay_1871_street_furniture.py and street-trees.js `form: 'arborvitae'`, with their own card).
  Which lots, how many and how tall are reconstructed. The graves' own draw is untouched: the same
  graves and markers stand in the same lots.
- **Still not drawn.** The vault, "at the northwest corner of the center intersection of the ten-foot
  wide main thoroughfares", and the Gateway on Dearborn Street "midway through the grounds" (Bannos,
  reading the 1845 plat) stand on the 1845 ground between Burton Place and North Avenue. Only Bannos's
  text places them, its rights are unresolved, and no source read says what either looked like
  (Pinkerton names neither; his chapter has only the fence on the west side), so drawing them would be
  geometry from an unresolved source with a wholly invented form. If the plat's rights are cleared (or
  another plan is found), the gateway stands on the Dearborn Street fence about midway between Burton
  Place's line (about N 2614, 280 feet south of North Avenue) and North Avenue (N 2699.5), near N 2657,
  and the vault near the 1845 ground's centre, north-east of the patch. Lot railings and curbs: no
  source read describes any here.

## Ogden's Grove (M4, round 4, 2026-12-19)

**Where.** No 1870-71 map, plat or view drawing the grove was found. The directories and later notices fix
the corner:

| source | says |
|---|---|
| `edwards_chicago_directory_1871` (alphabetical list) | "Rinderer Peter, Ogden's Grove Hall and saloon, 415 and 417 Clybourn av." |
| `chicago_tribune_1875_1876_ogdens_grove` | "Clybourn A. cars run to the Grove" (1 August 1875); "Ogden's Grove on Clybourn avenue", a procession "west on North avenue to the Grove" (3 July 1876); the festival's band and dancing platforms were put up for the day |
| `spies_trial_abstract_1887_ogdens_grove` | "a picnic at Ogden's Grove on Willow street, on the north side" (1885); "the prairie, about Clybourn avenue, behind Ogden's Grove" |
| `hollister_1888_picnic_grounds_guide` | "Ogden's Grove, 415 Clybourn Avenue ... P. Rinderer, at the Grove" (same number and keeper as 1871, so the grove had not moved) |
| `abendpost_1891_1903_ogdens_grove_notices` | "Clybourn u. Willow" (1891), "Ecke Willow und Clybourn Aves." (1892), "Clybourn Avenue und Willow Strasse" (1903) |
| `great_fire_leading_newspaper_accounts_1871`, `andreas_1885_v2` | the fire went north "until it reached Wright's Grove and Ogden's Grove, where its progress was impeded by the dampness of the timber" |

So the grove stood at the corner of Clybourn Avenue and Willow Street, and was wooded in 1871. Which side of
the corner, its bounds and its size are not given: it is laid on the north-east side of Clybourn Avenue,
south-east from Willow Street and Sheffield Avenue, back to Bissell Street and cut off 165 m down the avenue
(about 0.9 ha, the block the drawn streets' walks leave), a
size for a grove that held festivals of a thousand people (1876). Clybourn Avenue's
numbering is `reconstructed` in `data/context/1871/street_numbering.json` with no anchors, so nothing rests on
the number 415.

**What is drawn.** The park ground (grass, a path trodden in from a gate on Clybourn Avenue), 92 grove trees
(about one in eight young), a board fence on all four sides with the gate, and `ogdens_grove_hall_1871`: a
tall one-storey frame hall (10.4 by 21.3 m, its gable to the avenue) with a lower frame saloon beside it
(6.1 by 12.2 m), both on the avenue front 14 m down from the grove's tip at Sheffield Avenue and Willow Street. The directory attests the
hall and saloon but no picture or description of them was found, so their form is reconstructed; the
platforms of the 1876 festival are not drawn (put up for a day). The ground's park polygon clears the 13
reconstructed cottages the context city had laid on the block. Everything reconstructed is
`L-1871-ogdens-grove-4194`.

**The fire.** The fire accounts say the fire "reached" the grove and was slowed there. The 1871 fire outline
this project draws (`data/fire/1871.json`, north of North Avenue) runs east of Halsted Street, about 400 to
580 m east of the grove, so the grove and its hall are drawn unburnt (`fire.fate: survived`); the outline is
not moved. The disagreement is recorded here and in the liberty.

**Wright's Grove** (Clark Street and Diversey Avenue) is past the scene's north edge (N 4350) and is not drawn.

**Not found.** Any 1870s view of the grove or its hall; a Rascher or Sanborn sheet of this part of Clybourn
Avenue (none read). A documentary history that quotes 1869 notices of the grove (German Workers in Chicago,
1988) is a lending-library book on the Internet Archive (restricted) and was not read.

