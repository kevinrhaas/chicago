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
- **Library rooms (D4), private baths (D6), bank and telegraph offices (D9)**: not lettered in this
  round; they are upstairs rooms the directory places only by number, and the shop faces' boards already
  carry the firms the directory numbers.
- **City-record entries left out**: those off the shop faces (Monroe, South Water, Fifth Avenue, the
  West and North Divisions; Fenian Hall and McKee's Building stand just beyond them), those the entry
  does not put on a corner or number (Light Guard Hall "State, cor. Randolph", Masonic Temple
  "nr. Washington"), and those already drawn as structures.
- **D10 street stands**: no photograph of a news or food stand in 1871 Chicago was found (the audit's
  search, and the Carbutt and Dearborn Street photographs looked at here show none); none is drawn.
- **Trades' Assembly Hall**, 259 and 261 Randolph, is in the Lind Block's numbers; its hall is not lettered
  (the engraving shows no such board).

## Where the sources disagree

- **Fullerton Block and King's Block** are both printed at Washington's north-west corner of Dearborn.
  King's Block is lettered on the Washington Street front and the Fullerton Block on the Dearborn
  Street front of the same corner (inferred).
- **Rice's Building**, "74 to 81 Dearborn": the first number (the west side) is taken.
