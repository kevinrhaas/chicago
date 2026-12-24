# T-4192 — 1871 downtown buildings from Andreas's engravings, the Lind Block fire survivor, named blocks

`build.py` writes the seven structure records and their lettered sheets (`python3 build.py`,
`--only <id>`, `--probe` to print each footprint's world corners and any overlap), placed with
`docs/RESEARCH/civic-houses-1871-3955/place.py`. Liberty L-1871-downtown-4192. The engravings
are cropped into `data/sources/assets/landmarks_1871_t4192/` (README there), one source record each.

| item | what was done |
|---|---|
| D1 Lind Block | `lind_block_1871`, Randolph north-west corner of Market (Edwards), five storeys from Andreas p. 753 (drawn after the fire). It is a fire survivor (`data/fire/1871.json` `survivors`, and a spared ring `lind_block` at its middle), so the after-fire walk shows it whole. |
| D2 Hooley's Opera House | `hooleys_opera_house_1871`, 87-89 Clark, east side (Edwards: 89 S. Clark), opened 2 January 1871 (Andreas p. 609). No picture of the front was found (Andreas has none; the Library of Congress and the Carbutt stereographs of Clark Street searched): its form is reconstructed. |
| D3 Exchange Bank | `exchange_bank_building_1871`, Lake south-west corner of Clark (Edwards), Andreas p. 619. |
| D3 Union National | `union_national_bank_building_1871`, the "Union Building", La Salle south-west corner of Washington (Edwards), Andreas p. 620. |
| D3 Bee Hive | `bee_hive_bank_1871`, the State Savings Institution, 80-82 La Salle, Andreas p. 628. |
| D3 Republic Life | `republic_life_building_1871`, 159-163 La Salle, Andreas p. 637. |
| D3 Culver, Page & Hoyne | `culver_page_hoyne_building_1871`, 118-120 Monroe (the even side taken as the south), Andreas p. 487. |
| D7 named blocks | `tools/build_1871_block_names.py` reads the rest of the city record's "Public halls, blocks and buildings" (Edwards pp. 54-55) that stand on the shop faces: 14 named blocks become 63 with the hotels below. Each is read off the page images (Internet Archive leaves n45, n46) where the scan garbles it. A front's card now names its block (`block_name`). |
| D4/D5 halls | the halls in the list that stand on the faces are lettered with the blocks: Harmony Hall (48 Clark), Odd Fellows' Hall (114 Randolph), Jackson Hall (45 La Salle), the Firemen's Benevolent Association Hall (Dearborn between Randolph and Washington). |
| D8 small hotels | Anderson's European Hotel (147-151 Dearborn), Burke's European (140-142 Madison), Central House (182 Randolph), the City Hotel (Lake, south-east corner of State) and the European Hotel (State, south-west corner of Lake), from the classified "Hotels" (Edwards p. 1030, read off leaf n1027), lettered on their fronts. Hutchinson's European Hotel is left out (its corner of State and Monroe unread); the large hotels already stand as structures or named fronts. |
| D9 newspapers | the Staats Zeitung Building (Madison between Dearborn and Clark) is lettered; the Chicago Times and Tribune buildings already stand as structures. |

## Noted only

- **Second National Bank** (Lake north-west corner of Clark), **Fifth National Bank** (the Larmon Block,
  Washington north-east corner of Clark), **the Insurance Building** (Arcade Court; the YMCA library rooms),
  **the Lakeside Building**, **Pullman's offices**, **Fisk's building**: Andreas engraves each only in
  ruins (pp. 629, 630, 651, 486, 157, 727), which give no front to build from. The Larmon Block's name
  is already on its front; the rest stay generated fronts.
- **Blaney Hall** (Andreas p. 656) is an interior, upstairs in the Metropolitan Block, which already
  stands as a research landmark (Metropolitan Hall).
- **Walsh's store** (Andreas p. 53) is a one-storey store at Madison and Custom House Place from before
  1871; by 1871 Walsh managed the Western News Co. and Reynolds' Block stood on the corner (now lettered).
- **Library rooms (D4), private baths (D6), bank and telegraph offices (D9)**: not lettered (no board is
  pictured). Round 3 (2026-12-19) puts those printed at a number on a drawn face on the building's card as
  a "rooms and offices" row: the Chicago Library Association, four baths, eleven banks and trust companies,
  the clearing house, four telegraph offices and Porter's telegraph school. The list, and the lines not
  placed with why, are in `docs/RESEARCH/institutions-1871-4193/README.md` (liberty L-1871-rooms-4193).
- **City-record entries left out** by the first pass: those off the shop faces, those the entry does
  not put on a corner or number, and those already drawn as structures. Round 3 (below) placed what the
  sources allow and lists the rest with why.

## Round 3 (2026-12-19): the city record's leftovers

Every entry of the city record's "Public halls, blocks and buildings" (Edwards pp. 54-55, leaves n45
and n46, read again off the page images to the end of the list on p. 55) was gone through. Placed in
`block_names.json` (9; liberty L-1871-block-names-4192-r3):

| entry | the source's place | where it is lettered |
|---|---|---|
| Masonic Temple | city record "East side Dearborn, nr. Washington"; the alphabetical list "Masonic Temple, 85 and 87 Dearborn" (p. 612, leaf n605; the scan reads "K5"), the lodges "at Masonic Temple, 85 Dearborn" (p. 50, twice); Andreas vol. 2: on Dearborn Street, burnt in 1871 | east side of Dearborn between Randolph and Washington, at 85's share of the face (lettered at every tier) |
| Blake's Building | "180 and 182 Washington" (the scan reads "IfW"; the book heads it "BUIDING") | south side of Washington at the Fifth Avenue end; **no front is drawn there** (the corner building fronts Fifth Avenue), so nothing is lettered yet |
| Wheeler's Building | "S. Water, se. cor. Clark" (after p. 55's advertisement, missed by the first pass) | the Clark Street front of that corner (South Water has no face here), as the Berlin Block's on State |
| McKee's Building | "Randolph, ne. cor. Wabash av." | north side of Randolph at the Wabash corner, on a lettering face (full and balanced tiers) |
| Bowen's Building | "North side of Randolph, bet. Michigan and Wabash avs." | a front about the middle of that face |
| Scammon's Building | "Randolph, nw. cor. Michigan av." | its corner; **the drawn corner lot stands open** (the nearest fronts are about 10 m back on Randolph and on Michigan), so nothing is lettered yet |
| McCormick's Building | "Lake, nw. cor. Michigan av." | north side of Lake at the Michigan corner, on a lettering face (full tier) |
| Shepard Building | city record "East side Dearborn, bet. Monroe and Adams"; the directory's body "Shepard Building. Dearborn, se. cor. Monroe" (p. 817), which the generator reads once the face exists | east side of Dearborn at the Monroe corner, on a lettering face (full tier) |
| Tyler Block | "East side LaSalle, bet. Lake and S. Water" | on a lettering face; **no drawn front faces LaSalle there** (the corner buildings front Lake and South Water), so nothing is lettered yet |

The lettering faces (`block_names.json` `faces`) are drawn as `build_1871_directory_fronts.build_faces`
draws its faces, through the fitted streets, for Randolph and Lake between Michigan and Wabash,
LaSalle between South Water and Lake, and Dearborn between Monroe and Adams. They carry no numbers and serve the lettering only; a block is put
on one by its corner or between its ends.

Not placed, with why:

- **Light Guard Hall**, "State, cor. Randolph": no source found says which corner. Andreas (vol. 2)
  names only the earlier "old Armory Light Guard Hall, in Couch's building"; the directory's Light
  Guard Band met at 151 Randolph, a different hall; the 1868-9 Sanborn readings (sheets 9, 10, 14) name
  no such hall. Not placed.
- **Walker's Block**: the city record has "West side Dearborn, cor. Couch place", the alphabetical
  list (p. 918, leaf n913) "ws. Dearborn, cor. Court pl."; the two disagree, and neither says which
  side of the alley. Not placed.
- **Dole's Building** (S. Water, nw. cor. Clark), **Steel's Block** (LaSalle, nw. cor. S. Water),
  **Wicker's Building** (State, nw. cor. S. Water), the **Old Board of Trade Building** (north side
  S. Water between LaSalle and Wells), **Pardee's**, **Taylor's Block** and the **Lumbermen's
  Exchange**: no building is drawn on the north side of South Water, between the street and the river.
- **Fenian Hall** and the **Lloyd Block** (both Randolph, nw. cor. Fifth Avenue / Wells), **Volk's
  Building** (195 and 197 Washington), the **Chicago Mutual Life Insurance Building** (Fifth Avenue
  between Washington and Randolph, no side), **Teutonia Hall** (233 and 235 Randolph), the **Lincoln
  Block**, the **Garrett Building**, **Kents' Building** (151 and 153 Monroe), the **Lombard Block**
  ("nr. cor." Custom House place), the **Norton Block** and **Pomeroy's Building** (South Water
  numbers, which no face models), the **Academy of Design** (Adams), **De Haven Block**, **Andrews & Otis' Building**, the **Illinois Central Land Department Building**: beyond
  the detail rings, where no front is lettered, or on a street whose numbers no face models.
- **Honore Block**, **Wood's Museum**, the **Court House**, **Crosby's
  Opera House**, the **Chamber of Commerce**, the **Custom House**, the **Turner Halls** (DeKoven Street,
  Vorwaerts, North Side) and the **City Water Works**: drawn as structures of their own.
- **Masonic Hall** (in the Oriental Building), **Smith, Nixon and Ditson's Hall** (in Smith & Nixon's
  Block), **Blaney Hall** (Metropolitan Block), the **Arcade Court**: rooms or a court within blocks
  already lettered or drawn. Andreas (vol. 2) puts Blaney Hall at 53 and 55 Dearborn in 1867; the city
  record's 1871 entry is the Metropolitan Block, so it is left as noted above.
- **North Division**: the **Ewing** and **Uhlich Blocks** (North Clark between North Water and Kinzie)
  and **Purple's Block** (North Clark, ne. cor. Ontario) are within reach of the stops, but the drawn
  fronts there are generic frame shops of two storeys, not business blocks; a block's name is not put
  on them. The **Newberry Block**, **Kinzie Hall** ("nr."), the **Turners'** and **Wright Bros.
  Buildings** ("State, cor. Kinzie", no corner), **Germania Hall** ("cor.", no corner) and the rest of
  the North and West Divisions' halls are beyond the rings or not put on a corner or number.
- **D10 street stands**: no photograph of a news or food stand in 1871 Chicago was found (the audit's
  search, and the Carbutt and Dearborn Street photographs looked at here show none); none is drawn.
- **Trades' Assembly Hall**, 259 and 261 Randolph, is in the Lind Block's numbers; its hall is not lettered
  (the engraving shows no such board).

## Where the sources disagree

- **Fullerton Block and King's Block** are both printed at Washington's north-west corner of Dearborn.
  King's Block is lettered on the Washington Street front and the Fullerton Block on the Dearborn
  Street front of the same corner (inferred).
- **Rice's Building**, "74 to 81 Dearborn": the first number (the west side) is taken.
