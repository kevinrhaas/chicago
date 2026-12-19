# T-4193 — the 1871 institutions, seminaries, convents and churches

The owner's 1871 missing-places audit (2026-12-14) and its leftovers: the Home for the
Friendless, the seminaries and academies, the convents, the churches still missing and the
churches drawn as massing only. Liberty `L-1871-institutions-4193`.

    python3 docs/RESEARCH/institutions-1871-4193/build.py --probe   # where each lands, nothing written
    python3 docs/RESEARCH/institutions-1871-4193/build.py           # write the records

`institutions.py` holds the places and what the sources say; `build.py` writes the
landmark_1871 structures (T-3955's forms, `civic-schools-1871-3955/`) and merges the convents
and small churches into `data/landmarks/research.json`; `grace.py` is Grace Church, built to
Andreas's engraving.

## Built

| item | id | where (source) | form |
|---|---|---|---|
| I1 | `home_for_the_friendless_1871` | No. 911 Wabash Avenue (Edwards); set 40 m south of the plan's Twenty-third Street crossing, where the number falls | asylum, 3 storeys, reconstructed |
| I4 | `chicago_theological_seminary_1871` | Warren Avenue at Ashland Avenue (Edwards; Andreas vol. 2, p. 432) | Keyes Hall and the north wing, reconstructed |
| I4 | `baptist_theological_seminary_1871` | Rhodes Avenue by the University (Edwards; Andreas vol. 2, p. 438); west of the lattice street that stands for Rhodes | 4-storey school, reconstructed |
| I4 | `dearborn_seminary_1871` | Wabash Avenue and Twenty-second Street, the Follansbee house (Edwards' inset: moved there in September 1871) | a large house, reconstructed |
| I5 | `st_agatha_academy_1871` | Michigan Avenue between Twenty-fifth and Twenty-sixth (Edwards) | 3 storeys under a mansard, reconstructed |
| I5 | `chicago_academy_1871` | No. 11 Eighteenth Street (Edwards), by the numbering model | 2 storeys, reconstructed |
| I6 | `house_of_the_good_shepherd_1871` (research landmark) | east side of Sedgwick Street near Division (Edwards) | convent massing |
| I6 | `redemptorist_fathers_convent_1871` (research landmark) | No. 190 Church Street, beside St. Michael's (Edwards) | convent massing |
| I7 | `st_bridgets_bridgeport_1871` (research landmark) | Archer Avenue at Church Place (Edwards) | medium brick church |
| I7 | `all_saints_episcopal_1871` (research landmark) | Carpenter and Fourth Streets (Edwards; Andreas vol. 2, p. 413) | small frame church |
| I7 | `shields_mission_1871` (research landmark) | Twenty-sixth and Wentworth (Edwards) | small frame mission |
| I7 | `simpson_chapel_1871` (research landmark) | Bonfield Street near the Chicago & Alton crossing (Edwards) | small frame chapel |
| I8 | `grace_episcopal_church_1871` | east side of Wabash Avenue a short distance south of Fourteenth Street (Andreas vol. 2, p. 410; Edwards) | built to Andreas's engraving (p. 411); camera `data/reference_views/grace_episcopal_church_1871/`, match `matches` |

Grace Church's research massing (`grace_episcopal_1871`) is withdrawn from 1871 and stands for
1904 only.

## Noted only, and why

- **I3 the Reform School and the Catholic Asylum for Boys**: Edwards says only "Situated in
  Bridgeport"; Andreas vol. 2 places neither, vol. 3 names the Reform School only as a fund and a
  commission. No site.
- **I7 St. Stanislaus Kostka**: no address in Edwards; neither Andreas vol. 2 nor vol. 3 places
  the 1871 church. **Bethlehem** (Sangamon, north-west corner of Phillips): Phillips Street is not
  on the 1870 plan. **Swan Mission**: at the Rock Island car works, outside the scene.
  **Belden Avenue Mission**: a street, no place on it.
- **I8 SS. Peter and Paul, Sinai, the Messiah, the Immaculate Conception**: Andreas's list of
  illustrations has no engraving of any of them, and no other picture was found; they stay as
  T-4007's massing.
- **I5 Prairie Avenue Seminary and the Christian Brothers' academy**: their numbers are torn in
  the OCR. **The Academy of the Holy Name** is the Sisters of Charity's house, already standing.
- **I2 and I2b rooms** (the Old Ladies' Home in the Kimball block; the Brainard, Charity and
  Hahnemann dispensaries) and the seminaries and colleges kept in rooms (Bryant & Stratton's,
  Dyhrenfurth's, the Conservatory of Music, the College of Pharmacy, Bennett College, the Law
  Department): not done in the first round (no layer put a named room on a building's card);
  done in round 3, below ("Rooms on the generated buildings' cards"), except the Conservatory,
  the Old Ladies' Home and the Charity and Hahnemann dispensaries, which are not placed, with why.

## Where the sources disagree

- **Dearborn Seminary**: Edwards' list of seminaries prints it at "?65 Wabash av." (first figure
  lost) while his inset says it left 81-83 Wabash in September 1871 for the Follansbee house at
  Wabash and Twenty-second. The inset is the later word; the numbering model puts No. 865 at
  Twenty-second Street, which agrees. Built at the corner.
- **The House of the Good Shepherd**: Edwards puts it on Sedgwick near Division; Andreas vol. 3
  tells of its later house at Market and Hill Streets. The 1871 directory is taken for 1871.
- **Grace Church's side of Wabash Avenue**: neither Andreas nor Edwards names it; the east side
  follows T-4007's research placement (reconstructed).

## Rooms on the generated buildings' cards (round 3, 2026-12-19)

`tools/build_1871_occupancy.py` `ROOMS` is a reviewed list of institutions and offices Edwards' 1871 directory
prints at an address, each line read on the page image (Internet Archive leaf). It is written into
`data/context/1871/occupancy.json` `rooms` (apart from the occupancy's listings, which do not move), and
`renderers/web/js/city-context.js` (`roomsAttrs`) puts a **rooms and offices** row on the building's card: the
name and what it was, the printed line, page and page image (attested), and the building (inferred: the downtown
faces' numbering in directory_fronts.json, a printed corner, or a named block's corner). `--check` and `--self-test`
hold every room to a reviewed line, its page image, a building of the city graded no better than inferred, and every
reviewed line placed or set down as not placed with its reason. Liberty `L-1871-rooms-4193`.

| room | what | printed line (Edwards 1871) | address | building |
|---|---|---|---|---|
| Bryant and Stratton Business Institute | a business college | p. 48 (leaf n39): 'THE BRYANT AND STRATTON BUSINESS INSTITUTE—Larmon Block. Clark, cor. Washington.' | the Larmon Block | `context1871_core_0052_039_n_r00` |
| Dyhrenfurth's Educational and High School | a school | p. 48 (leaf n39): 'DYHRENFURTH'S EDUCATIONAL AND HIGH SCHOOL—122 and 124 Randolph.' | 122 and 124 Randolph | `context1871_core_0052_039_n_r09` |
| Dyhrenfurth's Ladies' Seminary | a seminary for young women | p. 48 (leaf n39): 'DYHRENFURTH'S LADIES SEMI ARY—124 Randolph.' | 124 Randolph | `context1871_core_0052_039_n_r09` |
| Dyhrenfurth's Commercial College | a commercial college | p. 48 (leaf n39): 'DYHRENFURTH'S COMMERCIAL COLLEGE—116 and 118 Randolph.' | 116 and 118 Randolph | `context1871_core_0165_010_s_r07` |
| Law Department of the University of Chicago | a law school, in rooms 32 and 34 | p. 48 (leaf n39): 'LAW DEPARTMENT OF THE UNIVERSITY OF CHICAGO—Rooms 32 and 34 Oriental building, 122 LaSalle.' | 122 LaSalle | `context1871_core_0045_003_s_r00` |
| Chicago College of Pharmacy | a college of pharmacy | p. 48 (leaf n39): 'CHICAGO COLLEGE OF PHARMACY—77 Dearborn.' | 77 Dearborn | `context1871_core_0059_010_n_r00` |
| Brainard Free Dispensary | a free dispensary | p. 48 (leaf n39): 'THE BRAINARD FREE DISPENSARY.—Jefferson, ne. cor. Randolph.' | N. Jefferson, ne. cor. W. Randolph | `context1871_core_0236_003_n_r11` |
| Bennett College of Eclectic Medicine and Surgery | a medical college | p. 48 (leaf n39): 'BENNETT COLLEGE OF ECLECTIC MEDICINE AND SURGERY—180 and 182 Washington.' | 180 and 182 Washington | `context1871_core_0074_034_n_r05` |
| Chicago Library Association | a library and reading room | p. 48 (leaf n39): 'CHICAGO LIBRARY ASSOCIATION—Library and reading room 50 LaSalle.' | 50 LaSalle | `context1871_core_0107_010_s_r00` |
| W. A. Hettich | baths | p. 982 (leaf n977): 'Hettich W. A. 135 Randolph' | 135 Randolph | `context1871_core_0165_011_n_r02` |
| Medicated Sulphur and Vapor Baths | baths, kept by Joel Prescott, M. D. | p. 982 (leaf n977): 'MEDICATED SULPHUR AND VAPOR BATHS, Joel Prescott, M. D. 175 Madison' | 175 Madison | `context1871_core_0116_009_n_r03` |
| R. W. Oliver's Turkish Baths | Turkish baths | p. 982 (leaf n977): 'Oliver R. W. (Turkish Baths.) 32 Washington' | 32 Washington | `context1871_core_0007_000_n_r09` |
| Soldan & Ward | baths | p. 982 (leaf n977): 'Soldan & Ward, 92 State' | 92 State | `context1871_core_0193_037_s_r02` |
| Chicago Clearing House | the banks' clearing house | p. 980 (leaf n975): 'Chicago Clearing House, Geo. A. Ives, manager, 82 Dearborn' | 82 Dearborn | `context1871_core_0059_009_s_r02` |
| City National Bank | a national bank | p. 980 (leaf n975): 'City National Bank, A. D. Reed, pres. A. B. Miner, asst. cash. 156 Washington' | 156 Washington | `context1871_core_0107_006_s_r05` |
| Commercial National Bank | a national bank | p. 980 (leaf n975): 'COMMERCIAL NATIONAL BANK, H. F. Eames, pres. M. D. Buchanan, cash. 55 Dearborn' | 55 Dearborn | `context1871_core_0055_000_s_r08` |
| Germania Bank | a bank | p. 980 (leaf n975): 'GERMANIA BANK, C. Knobelsdorff, pres. W. J. Haller, cash. 40 Clark' | 40 Clark | `context1871_core_0052_040_s_r09` |
| International Mutual Trust Co. | a trust company | p. 980 (leaf n975): 'INTERNATIONAL MUTUAL TRUST CO., B. Loewenthal, pres. Julius Busch, vice pres. F. A. Hoffmann, cash. R. Schloesser, asst. cash. 147 and 149 Randolph' | 147 and 149 Randolph | `context1871_core_0165_011_n_r05` |
| Merchants National Bank | a national bank | p. 980 (leaf n975): 'Merchants National Bank, C. B. Blair, pres. H. C. Wilson, sec. 108 and 110 LaSalle' | 108 and 110 LaSalle | `context1871_core_0107_006_s_r02` |
| National Bank of Commerce | a national bank | p. 980 (leaf n975): 'NATIONAL BANK OF COMMERCE, B. F. Hadduck, pres. E. Maynard, cash 83 Dearborn' | 83 Dearborn | `context1871_core_0059_009_n_r02` |
| National Loan & Trust Co. | a loan and trust company | p. 980 (leaf n975): 'NATIONAL LOAN & TRUST CO., George C. Smith, pres. Lester Bradner, jr. vice pres. W. H. Park, cash. 92 LaSalle' | 92 LaSalle | `context1871_core_0107_007_s_r00` |
| Traders National Bank | a national bank | p. 981 (leaf n976): 'TRADERS NATIONAL BANK, J. O. Rutter, pres. Thomas P. Tallman, cash. 44 Clark' | 44 Clark | `context1871_core_0052_040_s_r08` |
| Union Insurance & Trust Co. | an insurance and trust company | p. 981 (leaf n976): 'UNION INSURANCE & TRUST CO., Stephan W. Rawson, pres. Wm. B. Hoswell, cash. 133 Dearborn' | 133 Dearborn | `context1871_core_0059_004_n_r10` |
| German Savings Bank | a savings bank | p. 981 (leaf n976): 'German Savings Bank, H. Greenebaum, pres. A. Wise, cash. 34 and 36 LaSalle' | 34 and 36 LaSalle | `context1871_core_0054_000_n_r00` |
| Merchants, Farmers and Mechanics Savings Bank | a savings bank | p. 981 (leaf n976): 'MERCHANTS, FARMERS AND MECHANICS SAVINGS BANK, exclusively a Savings Bank. Sydney Myers, cash. 13 Clark' | 13 Clark | `context1871_core_0052_042_n_r00` |
| Porter's National Telegraph College | a telegraph school, in room 9 | p. 1102 (leaf n1103): 'Porter's National Telegraph College, E. Payson Porter, propr. office, room 9, 124 Washington' | 124 Washington | `context1871_core_0210_006_s_r03` |
| Atlantic & Pacific Telegraph Co. | a telegraph office | p. 1102 (leaf n1103): 'Atlantic & Pacific Telegraph Co. 128 Washington' | 128 Washington | `context1871_core_0210_006_s_r04` |
| Great Western Telegraph Co. | a telegraph office | p. 1102 (leaf n1103): 'Great Western Telegraph Co. D. A. Gage, pres. J. R. Doolittle, jr sec. A. H. Bliss, gen. supt. 84 LaSalle' | 84 LaSalle | `context1871_core_0056_012_s_r08` |
| Pacific & Atlantic Telegraph Co. | a telegraph office | p. 1102 (leaf n1103): 'Pacific & Atlantic Telegraph Co. office, 91 Clark' | 91 Clark | `context1871_core_0052_039_n_r02` |
| Western Union Telegraph Co. | a telegraph office | p. 1102 (leaf n1103): 'Western Union Telegraph Co. R. C. Rankin, manager, 94 and 96 LaSalle' | 94 and 96 LaSalle | `context1871_core_0107_007_s_r00` |

**Not placed**, each with its reason (also in `occupancy.json` `rooms.not_placed`):

- **Chicago Conservatory of Music** (p. 48, 'CHICAGO CONSERVATORY OF MUSIC—211 Wabash av.'): Wabash Avenue's numbers have no side in the town's street numbering (no corner the book prints with a quarter and a number votes one), so which side of the avenue No. 211 stood on is not known.
- **Charity Dispensary of Chicago** (p. 48, 'CHARITY DISPENSARY OF CHICAGO—Office, Indiana, cor. N. Dearborn. Rush Medical College building.'): Its office is in the Rush Medical College building, which the town draws as a structure of its own (rush_medical_college_1871) with its own card; this list writes only the generated buildings' cards.
- **Hahnemann College Dispensary** (p. 48, 'HAHNEMANN COLLEGE DISPENSARY.—East side Cottage Grove av. nr. 29th. Open for the medical and surgical treatment of the sick poor of the city, each day, except Sundays, throughout the year.'): No number: it is printed at the Hahnemann Medical College's own address (east side of Cottage Grove Avenue near 29th Street), and the college is drawn as a structure of its own (hahnemann_medical_college_1871) with its own card.
- **Old Ladies' Home** (p. 48, 'OLD LADIES' HOME—Kimball block, Indiana av. bet. 26th and 27th.'): The line gives a block, not a number or a side; the alphabetical list's 'Old Ladies Home ... 1245 Indiana av.' (OCR line 180984) is a number on a street numbered only at the pooled rate and with no side, so neither the block face nor the building is known.
- **Chicago Law Institute** (p. 48, 'CHICAGO LAW INSTITUTE—Room 48 Court House. Julius Rosenthal, librarian.'): Its room is in the Court House, which the town draws as a structure of its own (cook_county_court_house_1871) with its own card.
- **Union Catholic Library Association** (p. 48, 'UNION CATHOLIC LIBRARY ASSOCIATION—151 and 153 Monroe.'): Monroe Street's numbers are read only at the pooled rate (no anchor) and have no side, so the block face is not known.
- **Young Men's Christian Association library** (p. 48, 'YOUNG MEN'S CHRISTIAN ASSOCIATION—Library and reading rooms, Insurance building, Arcade court.'): No number: the Insurance building on Arcade Court, which is not one of the town's numbered faces and is not drawn as a named building (Andreas engraves it only in ruins).
- **John Becker** (p. 982, 'Becker John, Clark, ne. cor. Randolph'): Printed at a corner, not a number; this round takes baths, banks and telegraph offices only at a printed number.
- **Petillon Bros.** (p. 982, 'Petillon Bros. Dearborn, se. cor. Madison'): Printed at a corner, not a number; this round takes baths, banks and telegraph offices only at a printed number.
- **C. E. Bennett** (p. 982, 'Bennett C. E. 100 State'): Already lettered on its front by the directory signs (directory_fronts.json), whose card names it.
- **Alexander Ribolla** (p. 982, 'Ribolla Alexander, 111 Monroe'): Monroe Street's numbers are read only at the pooled rate and have no side (the occupancy already carries this line as a business, reconstructed).
- **Marine Company of Chicago** (p. 980, 'MARINE COMPANY of Chicago, J. Young Scammon, pres. ... Eugene C. Long, treas. 156 Lake'): The sources disagree: an even number puts it on the north side of Lake Street, but its office was probably the Marine Bank building at Lake and LaSalle's south-east corner, drawn as its own structure (directory_fronts.json records the same conflict).
- **Mechanics National Bank** (p. 980, 'MECHANICS NATIONAL BANK J. Young Scammon, pres. ... 154 Lake'): J. Young Scammon's second bank, with the Marine Company's conflict: its even number and the Marine Bank building disagree about the side of Lake Street.
- **Prairie State Loan and Trust Co.** (p. 981, 'Prairie State Loan and Trust Co. Bacon Wheeler, pres. C. B. Meyer, cash. 95 W. Randolph'): West Randolph Street's numbers are anchored but have no side, so the block face is not known.
- **Real Estate Loan & Trust Co.** (p. 981, 'REAL ESTATE LOAN & TRUST CO., Benj. Lombard, pres. ... 105 and 107 Monroe'): Monroe Street's numbers are read only at the pooled rate and have no side.
- **The banks printed at a corner, not a number** (Cook County National, Fifth National, Fourth National, German National,
  Hibernian, Second National, Third National, Chicago Savings Institution, Merchants Savings, Normal Banking Co.; pp. 980-981):
  not in this round, which takes D9 offices only at a printed number. The First National, Union National, State Savings
  (Bee Hive), Marine and Chamber of Commerce banks stand in drawn structures with their own cards.
