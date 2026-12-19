# T-4193 — the 1871 institutions, seminaries, convents and churches

The owner's 1871 missing-places audit (2026-12-14) and its leftovers: the Home for the
Friendless, the seminaries and academies, the convents, the churches still missing and the
churches drawn as massing only. Liberty `L-1871-institutions-4193`.

    python3 docs/RESEARCH/institutions-1871-4193/build.py --probe   # where each lands, nothing written
    python3 docs/RESEARCH/institutions-1871-4193/build.py           # write the records

`institutions.py` holds the places and what the sources say; `build.py` writes the
landmark_1871 structures (T-3955's forms, `civic-schools-1871-3955/`) and merges the convents
and small churches into `data/landmarks/research.json`; `grace.py` is Grace Church, built to
Andreas's engraving; `messiah.py` is the Church of the Messiah, built to Carbutt's stereographs
(round 4, below).

## Built

| item | id | where (source) | form |
|---|---|---|---|
| I1 | `home_for_the_friendless_1871` | No. 911 Wabash Avenue (Edwards); set 40 m south of the plan's Twenty-third Street crossing, where the number falls | asylum, 3 storeys, reconstructed |
| I4 | `chicago_theological_seminary_1871` | Warren Avenue at Ashland Avenue (Edwards; Andreas vol. 2, p. 432) | Keyes Hall and the north wing, reconstructed |
| I4 | `baptist_theological_seminary_1871` | Rhodes Avenue by the University (Edwards; Andreas vol. 2, p. 438); west of the lattice street that stands for Rhodes | 4-storey school, reconstructed |
| I4 | `dearborn_seminary_1871` | Wabash Avenue and Twenty-second Street, the Follansbee house (Edwards' inset: moved there in September 1871) | a large house, reconstructed |
| I5 | `st_agatha_academy_1871` | Michigan Avenue between Twenty-fifth and Twenty-sixth (Edwards) | 3 storeys under a mansard, reconstructed |
| I5 | `chicago_academy_1871` | No. 11 Eighteenth Street (Edwards), by the numbering model | 2 storeys, reconstructed |
| I5 | `prairie_avenue_seminary_1871` | Nos. 819 and 821 Prairie Avenue (Edwards p. 48 read on the page image; Andreas vol. 2, p. 116): east side, about 22 m south of Sixteenth Street (see "Round 3" below) | a brick house of 2 storeys and an attic, reconstructed |
| I5 | `christian_brothers_academy_1871` | No. 99 Van Buren Street (Edwards pp. 48 and 198, read on the page images; Andreas vol. 2, p. 115): north side, at the corner west of Fourth Avenue; burned (Colbert and Chamberlin, p. 293) | 4-storey brick school under a mansard, reconstructed |
| I5 | `holy_name_academy_1871` | Nos. 295-97 Huron Street (Edwards p. 48; Andreas vol. 2, pp. 115 and 404), by the numbering model; burned | 2-storey frame house, reconstructed |
| I6 | `house_of_the_good_shepherd_1871` (research landmark) | east side of Sedgwick Street near Division (Edwards) | convent massing |
| I6 | `redemptorist_fathers_convent_1871` (research landmark) | No. 190 Church Street, beside St. Michael's (Edwards) | convent massing |
| I7 | `st_bridgets_bridgeport_1871` (research landmark) | Archer Avenue at Church Place (Edwards) | medium brick church |
| I7 | `all_saints_episcopal_1871` (research landmark) | Carpenter and Fourth Streets (Edwards; Andreas vol. 2, p. 413) | small frame church |
| I7 | `shields_mission_1871` (research landmark) | Twenty-sixth and Wentworth (Edwards) | small frame mission |
| I7 | `simpson_chapel_1871` (research landmark) | Bonfield Street near the Chicago & Alton crossing (Edwards) | small frame chapel |
| I8 | `grace_episcopal_church_1871` | east side of Wabash Avenue a short distance south of Fourteenth Street (Andreas vol. 2, p. 410; Edwards) | built to Andreas's engraving (p. 411); camera `data/reference_views/grace_episcopal_church_1871/`, match `matches` |
| I8 | `church_of_the_messiah_wabash_1871` | north-east corner of Wabash Avenue and Hubbard Court (Andreas vol. 2, p. 439; Edwards); survived the fire | built to Carbutt's stereographs; camera `data/reference_views/church_of_the_messiah_wabash_1871/`, match `matches` (round 4, below) |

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
- **I8 SS. Peter and Paul, Sinai, the Immaculate Conception**: no picture of any as it stood in
  1871 was found (searched in round 4, below); they stay as T-4007's massing. The Church of the
  Messiah, first noted here, was found in two stereographs and built in round 4.
- **I5** (Prairie Avenue Seminary, the Christian Brothers' academy, the Academy of the Holy Name):
  first noted only; read and built in round 3, below.
- **I2 and I2b rooms** (the Old Ladies' Home in the Kimball block; the Brainard, Charity and
  Hahnemann dispensaries) and the seminaries and colleges kept in rooms (Bryant & Stratton's,
  Dyhrenfurth's, the Conservatory of Music, the College of Pharmacy, Bennett College, the Law
  Department): not done in the first round (no layer put a named room on a building's card);
  done in round 3, below ("Rooms on the generated buildings' cards"), except the Conservatory,
  the Old Ladies' Home and the Charity and Hahnemann dispensaries, which are not placed, with why.

## Round 3 (2026-12-19): the I5 academies read on the page images

The scanned text of Edwards' "Academies and Seminaries, etc." (p. 48, Internet Archive image n39,
`https://archive.org/details/edwardsannualdir141871chic/page/n39/mode/1up`) is torn; the page
image reads plainly:

- "ACADEMY OF THE CHRISTIAN BROTHERS—99 East Van Buren." (scanned: "(Kt East Van Burt-n"). The
  alphabetical list agrees: "Christian Brothers College, Bro. Mathew, prin. 99 Van Buren" (p. 198,
  image n191), and so does Andreas (vol. 2, p. 115: "No. 99 VanBuren Street. 1869-1871"). Andreas
  vol. 3, p. 416: the Union Catholic Library Association's first meeting (1868) "was held in the
  Academy of the Christian Brothers, on Van Buren Street". Colbert and Chamberlin, p. 293, list
  "Christian Brothers' College, $80,000" among the Catholic losses by the fire.
- "PRAIRIE AVENUE SEMINARY—821 Prairie av." (scanned: "H->1"). Andreas vol. 2, p. 116: "Barker,
  Mrs. Alice, No. 819 Prairie Avenue, 1868 (afterward Prairie Avenue Seminary)" and "Prairie Avenue
  Seminary, Oscar Fullaber, principal, Nos. 819 and 821 Prairie Avenue, 1870-1871".
- "DEARBORN SEMINARY FOR LADIES—985 Wabash av." (scanned: "065"; T-4193 read "?65", see below).
- "ACADEMY OF THE HOLY NAME—295 and 297 Huron."

No picture of any of the three was found (Andreas's list of illustrations has none; the Tribune
was not reachable from here: loc.gov timed out).

**Where Nos. 819-821 Prairie Avenue fall.** The scene's numbering model numbers Prairie Avenue at
the South Division's pooled rate from the river, with no anchor, and puts No. 821 between
Eighteenth and Twentieth Streets. Edwards' own street guide says otherwise (p. 60, image n51):
"PRAIRIE AV. fr. 16th s. to 31st ... This av. is numbered to correspond with State for the
convenience of parties using that line of cars." Two numbers the directory prints fix that
numbering here: "586 State, cor 12th" (p. 53, image n44) and "Ingraham G. S. ... r. 882 Prairie
av." (p. 461, image n454), whose house is the corner lot north-west of Eighteenth Street (old
No. 882, 1736 Prairie Avenue after the renumbering: the Tribune's permit of 8 August 1875 "at 882
Prairie avenue" for the lot's later owner, `chicago_tribune_1875_08_08_building_permits`; the
Glessner House blog and chicagology's page for 1736 Prairie, both cited in text only, name Ingraham
and old No. 882 there). On the line between them Nos. 819-821 fall about 22 m south of Sixteenth
Street, where the avenue began, and No. 815, the lowest number the directory prints on the avenue,
falls at Sixteenth Street: the two agree. The seminary is built there, on the east side (the odd
side: Ingraham's even number is on the west), as a brick house of two storeys and an attic
(`institutions._prairie_point`). Its place on the block is reconstructed.

**Where No. 99 Van Buren Street falls.** The model numbers Van Buren Street at the pooled rate from
the lake, with no anchor on the street, and puts No. 99 between State Street and Third Avenue. The
five downtown east-west streets the scene does anchor, from the directory's own corners, put No. 99
444-450 m west of Michigan Avenue on Lake, Randolph and Madison Streets (about 360 m on South Water
Street and 503 m on Washington Street); their median, about 445 m, is on Van Buren Street the
crossing of Fourth Avenue. (The pooled rate runs from the lake at about 0.28 to the metre, but the
anchored streets' first block, to Wabash Avenue, holds only about 22 numbers.) The German Methodist church "VAN BUREN STREET—Bet. Clark and 4th
av." with its pastor at No. 100 (Edwards) and the German and English school between Clark and
Fourth Avenue (`german_english_school_van_buren_1871`, already standing) agree. The academy is built
at the north-west corner of Van Buren Street and Fourth Avenue (the north side, where three of the
four anchored streets with a vote put their odd numbers), a four-storey brick school under a
mansard (a college whose fire loss was put at $80,000, about St. John's school of 1869 at $75,000).
It burned.

**The Academy of the Holy Name is a building of its own.** T-4193 set it aside as the Sisters of
Charity's convent, already standing opposite the cathedral (`sisters_of_charity_convent_1871`).
Andreas's sketch of the Church of the Holy Name (vol. 2, p. 404) tells it apart: opened in 1858 "in
a small building on Huron Street, near State", the academy moved in 1861 into "an old college
building, which had been moved from its former site, and located at Nos. 295-97 Huron Street",
which the fire destroyed; it was not reopened. So it is built at Nos. 295-97 Huron Street by the
scene's numbering model (Huron Street has no anchor: the place is reconstructed), on the north side,
as a two-storey frame house (a building that had been moved). The convent house stands as drawn;
whether the Sisters lived in the academy building is not read.

Liberty `L-1871-academies-4193`. Pictures: `/mnt/project-files/1871-leftovers-3/academies/`.

## Round 4 (2026-12-19): the churches and convents searched for a period picture

Liberty `L-1871-churches-pictures-4193-r4`. Pictures: `/mnt/project-files/1871-leftovers-4/churches/`.

Searched for every T-4007 church massing named in I8 and every convent in
`data/landmarks/research.json` with no picture: Andreas vols. 1-3 (the lists of illustrations and
the page images, Internet Archive), the J. Paul Getty Museum's Carbutt and Bullock stereographs
(every Chicago title in its collection), the Library of Congress, the New York Public Library's
digital collections, Wikimedia Commons, greatchicagofire.org and the Chicago History Museum's
ruins views, Digital Chicago's synagogue collection and Felsenthal's history of Sinai (1898).

**Built: the Church of the Messiah** (First Unitarian), `church_of_the_messiah_wabash_1871`.
John Carbutt photographed it twice: '179.—Unitarian Church, Wabash Avenue', a frontal view, and
'21. Church of the Messiah, Wabash av.', from the south-west (Getty 84.XC.979.2761 and
84.XC.979.2690, about 1865-1875, public domain; the left frames are committed in
`data/sources/assets/landmarks_1871_t4193/`). Andreas (vol. 2, p. 439) dates the building to
1863 and says it was saved in the fire, so the pictures show it as it stood in 1871. A camera is
solved on the frontal view (23 points on the front, rms 6.2 px; the focal length cannot be fixed
from one plane and is taken at 2100 px, a stereo lens of about five inches), and the front is
built to it: the nave's gable between two buttress-towers with octagons and spirelets, the
aisles' raking parapets and corner pinnacles, the corbel tables, the rose, the three
round-arched windows, the doorway in its ring on shafts over the steps; the south aisle's
ventilators from the oblique view. The side-by-side
(`docs/RESEARCH/photo-match/church_of_the_messiah_wabash_1871/carbutt_179-side-by-side.jpg`)
matches within the bar; the tracery and mouldings are simpler.

**It moves.** T-4007's massing (`church_of_the_messiah_1871`) stood on Cass Street at Michigan
Street in the North Division, inside the burned district: the place builder read Edwards's
"Hubbard ct." as the plan's Hubbard Street. Andreas ("on Wabash Avenue, north of Hubbard Court";
"on the very verge of the burned district") and Edwards ("Wabash av. corner Hubbard ct.") put it
in the South Division. It is built at the north-east corner of Wabash Avenue and Hubbard Court,
the front 2.2 m behind the avenue's building line (the steps stand clear of the walk), the south
wall 0.6 m behind the court's, outside every fire zone; the massing is withdrawn from 1871 and
kept as the record of the first reading. The town's lots and fillers were laid again round it.

**Not built: SS. Peter and Paul's Cathedral.** Andreas vol. 3 (1886), p. 781, engraves the
cathedral (leaf n828, signed Blomgren Bros.), but his text says the building of 1854 was enlarged
after 1861, improvements were paid off in 1874 and a clergy house added in 1883; the engraving of
1886 cannot be shown to be the building of 1871, so it is not built to it. It stays T-4007's
massing. A dated picture of the cathedral before 1871 would settle it.

**Not built: Sinai Temple** (the former Plymouth church at Van Buren Street and Third Avenue,
bought 1865, burned 1871). Andreas has no picture; Digital Chicago has only the congregation's
first house on Monroe Street (1861-63, from Meites 1924); Felsenthal's history has no
illustrations; the New York Public Library's "Sinai Congregation, Chicago" (Pageant of America,
vol. 10) could not be opened here and is a lead. It stays T-4007's massing.

**Not built: the Church of the Immaculate Conception.** No picture found in any of the
collections above. It stays T-4007's massing.

**Not built: the convents.** No picture of any as it stood in 1871 was found for St. Francis
Xavier's, the Sacred Heart, the Sisters of Charity, the Sisters of Charity
B.V.M., Notre Dame, the Sisters of the Good Shepherd, the Benedictine
Fathers and Nuns, the Sisters of Loretto, the Sisters of St. Francis, the House of the Good
Shepherd and the Redemptorist Fathers. Andreas vol. 3's St. Francis Xavier's Academy (p. 777) is
the building after the fire; the Getty's St. Joseph's ruins (Bullock) show only the church. They
stay as massing.

A lead for others: the Getty holds a Carbutt or Bullock view of the Christian Brothers' school in
ruins after the fire (84.XC.979.2549).

## Where the sources disagree

- **Dearborn Seminary**: Edwards' list of seminaries prints it at "985 Wabash av." (read on the page
  image in round 3; the scanned text has "065", which T-4193 read as "?65") while his inset says it
  left 81-83 Wabash in September 1871 for the Follansbee house at Wabash and Twenty-second. The inset
  is the later word and is kept; the scene's numbering model, carried past its last anchor near
  Fourteenth Street, puts No. 985 near Twenty-fourth Street (it would put No. 865 at Twenty-second,
  which T-4193 took for agreement). Built at the corner.
- **The numbering model south of Twelfth Street and on the unanchored downtown streets**: the model
  numbers Prairie Avenue and Van Buren Street at pooled rates and so falls a block or more from where
  the directory's own anchors put Nos. 819-821 Prairie and No. 99 Van Buren (above); State Street's
  586 at Twelfth, 882 Prairie at Eighteenth and 985 Wabash at Twenty-second all say the South
  Division's north-south numbers ran faster south of Twelfth Street than the model's rate. The model
  (`data/context/1871/street_numbering.json`, `tools/build_1871_occupancy.py`) is not changed here; the
  address the visitor's THEN line shows at these three buildings is the model's.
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

## Round 4 (2026-12-19): newspaper offices and small hotels on the generated buildings' cards

Round 4 extends the same reviewed list (`ROOMS`, now with `ROOMS_R4`) under liberty `L-1871-offices-4192-r4` (T-4192 D8 and D9, T-4193). It covers Edwards' classified 'Newspapers and Publications' on pp. 1053-1054 (leaves n1050-n1051) without the Tribune and the Times, which are structures with their own cards, and the classified 'Hotels' on pp. 1030-1031 (leaves n1027-n1028). Each line is read on the page image; where the OCR misreads a number, the image wins (145 Madison read as '1 15', 106 Madison as '100', 166 Washington as '106', 285 State as '985'). The Inter Ocean is not in the 1871 book: it was founded in 1872. The heading prints no Courier.

**Two new rules.** (1) A hotel line may take its building whole, which titles the card with the hotel's name, only where that building is a lodging form that no listing or directory sign already names. None of the four hotels placed qualifies, so each one is a room of its building. (2) A room is never put on a generated building that the renderer does not stand. `dropped_by_structures` reads `city-context.js` `droppedByStructure` together with the skyline landmarks and clearing grounds of `landmarks.js`. If the only building an address reaches is under a structure, the line goes in `UNDER_STRUCTURES`, which names that structure and sets the line down as not placed. The build confirms that the structure still covers that ground and that no other building fits. The rule also finds 11 of round 3's 30 rooms on buildings nobody could open, and they are now set down the same way. Round 3's Traders National Bank moves to the standing building nearest No. 44 Clark (`context1871_sanborn_s9_t0340`).

**Round 3's fifteen not placed, re-read:** none places. John Becker (Clark, ne. cor. Randolph), read at its corner, reaches only Baker's Wood Engraving Rooms block. Petillon Bros. (Dearborn, se. cor. Madison) is at the Tribune building's corner. The other thirteen keep their reasons: no side, a structure, a conflict between sources, or already lettered.

**Left for a later round:** the occupancy's own extraction reads the Orient House's '285 State' as '985 State'. Its listing therefore sits on `context1871_curve_0027_l_009`, far down State Street. Correcting it would move listings, residents and housing that this round does not touch.

**Placed (47)**:

| room | what | printed line (Edwards 1871) | address | building |
|---|---|---|---|---|
| Chicago Evening Journal | a newspaper office | p. 1053: 'CHICAGO EVENING JOURNAL, C. L. Wilson, editor and propr, 46 Dearborn' | 46 Dearborn | `context1871_core_0059_012_s_r00` |
| Chicago Evening Mail | a newspaper office | p. 1053: 'CHICAGO EVENING MAIL, Chicago Evening Mail Co. publishers, 106 Madison' | 106 Madison | `context1871_core_0116_007_s_r03` |
| Chicago Evening Post | a newspaper office | p. 1053: 'CHICAGO EVENING POST, Post Printing Co. publishers, 104 Madison' | 104 Madison | `context1871_core_0116_007_s_r03` |
| Chicago Republican | a daily and weekly newspaper's office | p. 1054: 'CHICAGO REPUBLICAN, (dailey and weekly), 93 Washington' | 93 Washington | `context1871_core_0210_005_n_r03` |
| Chicago Union | a newspaper office | p. 1054: 'Chicago Union, R. Michaelis, editor, 231 Randolph, and 106 Madison' | 106 Madison | `context1871_core_0116_007_s_r03` |
| Chicago Journal of Commerce | a newspaper office | p. 1053: 'CHICAGO JOURNAL OF COMMERCE, Tappan, McKillop & Co. proprs. entrance, 67 State' | 67 State | `context1871_sanborn_s10_t0405` |
| Die Freie Presse | a German newspaper's office | p. 1054: 'Die Frie Presse, Richard Michaelis, editor, office 172 Washington' | 172 Washington | `context1871_core_0210_007_s_r06` |
| Art Review | a publication's office | p. 1053: 'Art Review. J. J. Ormand, publisher. 115 Madison' | 115 Madison | `context1871_core_0116_007_n_r08` |
| Boquet Programme | a publication's office | p. 1053: 'Boquet Programme, J. J. Ormand, publisher, 115 Madison' | 115 Madison | `context1871_core_0116_007_n_r08` |
| Chicago Advertiser | a paper's office | p. 1053: 'Chicago Advertiser, Cass & Co. proprs. 172 LaSalle' | 172 LaSalle | `context1871_core_0107_003_s_r00` |
| Chicago Board of Trade Report | a market paper's office | p. 1053: 'CHICAGO BOARD OF TRADE REPORT, Joel Henry Wells, publisher, 114 Madison' | 114 Madison | `context1871_sanborn_s9_t0206` |
| Chicago Collector | a publication's office, in room 9 | p. 1053: 'Chicago Collector, Morse, Hanna & Co. publishers, room 9, 145 Madison' | 145 Madison | `context1871_core_0116_008_n_r04` |
| Chicago Commercial Express | a market paper's office | p. 1053: 'CHICAGO COMMERCIAL EXPRESS, Joel Henry Wells, editor and publisher, 114 Madison' | 114 Madison | `context1871_sanborn_s9_t0206` |
| Chicago Home Journal | a paper's office | p. 1053: 'Chicago Home Journal, J. H. Bascom, propr. 166 Randolph' | 166 Randolph | `context1871_core_0107_008_s_r05` |
| Chicago Medical Times | a monthly's office | p. 1054: 'Chicago Medical Times (monthly), John E. Hurlbut, editor, 129 Clark' | 129 Clark | `context1871_core_0052_033_n_r10` |
| Congregational Review | a bi-monthly's office | p. 1054: 'Congregational Review, bi-monthly, G. S. F. Savage, publisher, 84 Washington' | 84 Washington | `context1871_core_0059_006_s_r03` |
| Gem of the West and Soldiers Friend | a paper's office, in room 21 | p. 1054: 'Gem of the West and Soldiers Friend, C. A. Haviland, editor, room 21, Shepard blk' | the Shepard Building | `context1871_core_0059_003_n_r04` |
| Home Circle and Temperance Oracle | a monthly's office, in room 12 | p. 1054: 'Home Circle and Temperance Oracle (monthly), room 12, 194 Clark' | 194 Clark | `context1871_sanborn_s14_t0284` |
| Lyceum Banner | a paper's office, in room 85 | p. 1054: 'Lyceum Banner, room 85, 137½ Madison' | 137½ Madison | `context1871_core_0116_008_n_r03` |
| National Prohibitionist | a temperance paper's office, in room 1 | p. 1054: 'NATIONAL PROHIBITIONIST, Prohibitionist Co. publishers, room 1, 169 Clark' | 169 Clark | `context1871_core_0052_032_n_r02` |
| National Sunday School Teacher | a publication's office | p. 1054: 'National Sunday School Teacher, Adams, Blackmer & Lyon Publishing Co. proprs. office 162 Clark' | 162 Clark | `context1871_core_0052_032_s_r03` |
| Northwestern Christian Advocate | a church paper's office | p. 1054: 'Northwestern Christian Advocate, Hitchcock & Walden, publishers, 66 Washington' | 66 Washington | `context1871_core_0210_004_s_r03` |
| Present Age | a publication's office | p. 1054: 'Present Age, J. J. Ormond, publisher, 115 Madison' | 115 Madison | `context1871_core_0116_007_n_r08` |
| The Arts | a publication's office | p. 1054: 'THE ARTS, J. M. Hirsch, publisher, 183 Lake' | 183 Lake | `context1871_core_0108_010_s_r08` |
| The Bright Side | a paper's office | p. 1054: 'THE BRIGHT SIDE, The Bright Side Co. pub. 114 Madison' | 114 Madison | `context1871_sanborn_s9_t0206` |
| The Catholic Weekly | a weekly's office | p. 1054: 'The Catholic Weekly, Francis X. Brandecker, editor, 47 LaSalle' | 47 LaSalle | `context1871_core_0107_010_n_r02` |
| The Chicago Mercantile Journal | a trade paper's office | p. 1054: 'THE CHICAGO MERCANTILE JOURNAL, Jefferson & Wroe, publishers and proprs. 47 LaSalle' | 47 LaSalle | `context1871_core_0107_010_n_r02` |
| The Chronicle | a paper's office, in rooms 54 to 56 | p. 1054: 'The Chronicle, John J. W. O'Donoghue, propr. rooms 54, 55 and 56, 145 Madison' | 145 Madison | `context1871_core_0116_008_n_r04` |
| The Detector | a publication's office | p. 1054: 'The Detector, Lunt, Tisher & Co. publishers, 166 Washington' | 166 Washington | `context1871_core_0210_007_s_r05` |
| The Family Circle | a paper's office | p. 1054: 'The Family Circle, C. G. G. Paine, editor, 85 Washington' | 85 Washington | `context1871_core_0210_005_n_r01` |
| The Herald | a monthly's office | p. 1054: 'The Herald (monthly), George I. Yeager, editor and publisher, 76 and 78 LaSalle' | 76 and 78 LaSalle | `context1871_core_0056_012_n_r09` |
| The Independent Trade Register | a trade paper's office | p. 1054: 'The Independent Trade Register, Lunt, Tisher & Co. publishers, 166 Washington' | 166 Washington | `context1871_core_0210_007_s_r05` |
| The Interior | a church paper's office, in room 6 | p. 1054: 'THE INTERIOR, W. S. Mills, publisher, room 6, 177 S. Clark' | 177 S. Clark | `context1871_core_0052_031_n_r03` |
| The Land Owner | a monthly's office, in room 15 | p. 1054: 'The Land Owner (monthly), J. M. Wing & Co. publishers and proprs. room 15, Shepard bldg.' | the Shepard Building | `context1871_core_0059_003_n_r04` |
| The People's Weekly | a weekly's office | p. 1054: 'The People's Weekly, E. Searle, editor, 165 Washington' | 165 Washington | `context1871_core_0210_007_n_r03` |
| The Present Age | a publication's office | p. 1054: 'The Present Age, 106 Randolph' | 106 Randolph | `context1871_core_0165_010_s_r04` |
| The Restitution | a church paper's office | p. 1054: 'The Restitution, Thomas Wilson, editor, 191 Dearborn' | 191 Dearborn | `context1871_core_0059_002_n_r02` |
| The Workingman's Advocate | a labour paper's office | p. 1054: 'THE WORKINGMAN'S ADVOCATE, A. C. Cameron, pub. 155 Clark' | 155 Clark | `context1871_core_0052_033_n_r01` |
| The Young Messenger | a paper's office, in room 21 | p. 1054: 'The Young Messenger, W. T. Dwight, editor, 21 Larmon blk.' | the Larmon Block | `context1871_core_0052_039_n_r00` |
| Western Catholic | a church paper's office | p. 1054: 'Western Catholic, Dee & Co. publishers, 141 Madison' | 141 Madison | `context1871_core_0116_008_n_r04` |
| Western Railway Guide | a monthly railway guide's office | p. 1054: 'WESTERN RAILWAY GUIDE, monthly, Rand, McNally & Co. pubs. 49, 51 and 53 Clark' | 49, 51 and 53 Clark | `context1871_core_0052_040_n_r05` |
| Western Rural | a farm paper's office | p. 1054: 'WESTERN RURAL, H. N. F. Lewis, editor and propr. 113 Madison' | 113 Madison | `context1871_core_0116_007_n_r07` |
| Young Folks' Rural | a children's paper's office | p. 1054: 'YOUNG FOLKS' RURAL, H. N. F. Lewis, editor and propr. 113 Madison' | 113 Madison | `context1871_core_0116_007_n_r07` |
| Hutchinson's European Hotel | a hotel | p. 1031: 'Hutchinson's European Hotel, E. H. Hutchinson & Co. propr. State, ne. cor. Monroe' | State, ne. cor. Monroe | `context1871_core_0130_001_n_r09` |
| Schall's House | a hotel | p. 1031: 'Schall's House, George Koch, propr. 207 and 209 Randolph' | 207 and 209 Randolph | `context1871_core_0165_013_n_r03` |
| New York House | a hotel | p. 1031: 'New York House, Peter Drendel, propr. 227, 229 and 231 Randolph' | 227, 229 and 231 Randolph | `context1871_core_0080_004_n_r04` |
| Washington House | a hotel | p. 1031: 'Washington House, Jacob Becker, propr. 244 Randolph' | 244 Randolph | `context1871_core_0165_014_s_r04` |

**Not placed (95 new lines, and 13 of round 3's re-read)**, each with its reason (also in `occupancy.json` `rooms.not_placed`):

| line | printed line (Edwards 1871) | why |
|---|---|---|
| Chicago Commercial Bulletin | p. 1053: 'Chicago Commercial Bulletin (daily and weekly), Howard, White & Crowell, publishers, 156 Washington' | Its address (156 Washington) reaches only ground where the town draws the Union National Bank Building (union_national_bank_building_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Evening Lamp | p. 1054: 'Evening Lamp, A. N. Kellogg, propr. 110 and 112 Madison' | No shop or business block of two storeys or more stands where the directory's numbering of the face puts No. 110 (the fronts there are drawn as dwellings, to their 1868-9 Sanborn outlines), so the building is not known. |
| Illinois Staats Zeitung | p. 1054: 'ILLINOIS STAATS ZEITUNG, Illinois Staats Zeitung Co. publishers, A. C. Hesing, pres. C. P. Pietsch, sec. 104 Madison' | Already lettered on its front: the directory signs letter the Illinois Staats Zeitung Co. at 104 Madison (directory_fronts.json), and the Staats Zeitung Building's name is lettered on that block face (block_names.json). |
| Illinois Volks Zeitung | p. 1054: 'ILLINOIS VOLKS ZEITUNG, German Printing and Publishing Co. publishers, 124 5th av.' | Fifth Avenue's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Augustana | p. 1053: 'Augustana, T. N. Hasselquist and A. R. Cervin, editors, 139 N. Clark' | North Clark Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Chicago City Directory | p. 1053: 'CHICAGO CITY DIRECTORY, Richard Edwards, publisher, office, 164 Clark' | Already named on its building's card: the occupancy carries this line as that building's business (placed by Clark Street's anchored numbering). |
| Chicago Democrat | p. 1053: 'Chicago Democrat, H. S. Knapp, editor, published weekly, 154 Washington' | Its address (154 Washington) reaches only ground where the town draws the Union National Bank Building (union_national_bank_building_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Chicago Dry Goods Price List | p. 1053: 'Chicago Dry Goods Price List, Aug. C. Schooley, publisher, 45 Madison' | No front looks onto Madison Street where the directory's numbering of the face puts No. 45, and no corner building's side fills that stretch, so the building is not known. |
| Chicago Legal News | p. 1053: 'Chicago Legal News, Mrs. Myra Bradwell, editress, 80 Washington' | Its address (80 Washington) reaches only ground where the town draws the A. D. Titsworth engine house (titsworth_engine_house_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Chicago Magazine | p. 1053: 'CHICAGO MAGAZINE, Mrs. M. L. Rayne, editor and propr. 110 Dearborn' | Its address (110 Dearborn) reaches only ground where the town draws the Chicago Times building (chicago_times_building_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Chicago Railway Review | p. 1054: 'Chicago Railway Review, D. C. Brooks, publisher, rooms 49, 52 and 53, Lombard blk.' | No number: rooms in the Lombard Block, which the directory's list of blocks as read for the town (block_names.json) does not place on a drawn front. |
| Chicago Cynosure | p. 1054: 'Chicago Cynosure, Rev. J. Blanchard, editor, 88 LaSalle' | Its address (88 LaSalle) reaches only ground where the town draws the State Savings Institution (the Bee Hive) (bee_hive_bank_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Commercial Report and Market Review | p. 1054: 'Commercial Report and Market Review, Daley, Cowles & Dunkley, publishers, 84 and 86 LaSalle' | Its address (84 and 86 LaSalle) reaches only ground where the town draws the State Savings Institution (the Bee Hive) (bee_hive_bank_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Everybody's Paper | p. 1054: 'Everybodys Paper, published by F. H. Revell, Y. M. C. A. 6 Arcade ct.' | No number: the Young Men's Christian Association's rooms on Arcade Court, which is not one of the town's numbered faces (the round-3 library line has the same reason). |
| Fremad | p. 1054: 'Fremad (Scandinavian), S. Beder, propr. room 5, 1 N. Clark' | North Clark Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Gamla och Nya Hemlandet | p. 1054: 'Gamla Och Nya Hemlandet, J. A. Enander, editor, 139 N. Clark' | North Clark Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Heavenly Tidings | p. 1054: 'Heavenly Tidings, published by Y. M. C. A. 6 Arcade ct.' | No number: the Young Men's Christian Association's rooms on Arcade Court, which is not one of the town's numbered faces (the round-3 library line has the same reason). |
| Lakeside Monthly | p. 1054: 'Lakeside Monthly, Reed, Browne & Co. publishers, room 18, Tribune bldg.' | Its room is in the Tribune building, which the town draws as a structure of its own (tribune_building_1871) with its own card. |
| Life Boat | p. 1054: 'Life Boat, 115 and 117 Dearborn, E. C. Eggleston & John W. Dean, editors and proprs.' | Its address (115 and 117 Dearborn) reaches only ground where the town draws the Dearborn Theatre (dearborn_theatre_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Manford's Magazine | p. 1054: 'Manford's Magazine, E. Manford, publisher, 32 Reynolds blk.' | Its address (Dearborn, sw. cor. Madison) reaches only ground where the town draws the four-storey block at the south-west corner of Madison and Dearborn (madison_dearborn_sw_corner_block_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Missionaren | p. 1054: 'Missionaren, E. Norelius, editor, 139 N. Clark' | North Clark Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Northwestern Review | p. 1054: 'Northwestern Review (monthly), R. R. Dearden, publisher, 33 Union bldg.' | No street number: a room in the Union building, which the directory's list of blocks as read for the town (block_names.json) does not place on a drawn front. |
| Nya Verlden | p. 1054: 'Nya Verlden, A. Chaiser, propr. room 4, 1 N. Clark' | North Clark Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Our Boys | p. 1054: 'Our Boys, F. K. Morrill, ed. and propr. 854 W. Madison' | West Madison Street's numbers are anchored but have no side, so the block face is not known. |
| Railroad Gazette | p. 1054: 'RAILROAD GAZETTE, A. N. Kellogg, publisher and propr. 110 and 112 Madison' | No shop or business block of two storeys or more stands where the directory's numbering of the face puts No. 110 (the fronts there are drawn as dwellings, to their 1868-9 Sanborn outlines), so the building is not known. |
| Real Estate and Building Journal | p. 1054: 'Real Estate and Building Journal, T. A. Hungerford & Co. publishers, 160 Washington' | Its address (160 Washington) reaches only ground where the town draws the Union National Bank Building (union_national_bank_building_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Religio-Philosophical Journal | p. 1054: 'Religio-Philosophical Journal, S. S. Jones, editor and propr. John Francis, associate editor, 187 Clark' | No shop or business block of two storeys or more stands on the east side of Clark Street within 20 m of where the street's numbering, read on past its last anchor (No. 159), puts No. 187. |
| School Festival | p. 1054: 'School Festival (quarterly), Alfred L. Sewell & Co. publishers, 80 Washington' | Its address (80 Washington) reaches only ground where the town draws the A. D. Titsworth engine house (titsworth_engine_house_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Showman's Rail Road Guide | p. 1054: 'Showman's Rail Road Guide, A. W. Hall & Co. proprs. room 18, Crosby Opera House' | Its room is in Crosby's Opera House, which the town draws as a structure of its own (crosbys_opera_house_1871) with its own card. |
| Svenska Amerikanaren | p. 1054: 'Svenska Amerikanaren (Swedish), published weekly, 158 Clark' | Its address (158 Clark) reaches only ground where the town draws the Olympic Theatre (olympic_theatre_1871), a structure with its own card, so no generated building stands there to carry the line. |
| The Advance | p. 1054: 'THE ADVANCE, W. H. Schuyler, publisher, 25 Lombard blk.' | No number: rooms in the Lombard Block, which the directory's list of blocks as read for the town (block_names.json) does not place on a drawn front. |
| The American Builder | p. 1054: 'The American Builder (monthly), Charles D. Lakey, publisher, 151 Monroe' | Monroe Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| The Chicago Ledger | p. 1054: 'The Chicago Ledger, Bassett Bros. publishers, 95 and 97 W. Randolph' | West Randolph Street's numbers are anchored but have no side, so the block face is not known. |
| The Chicago Sun | p. 1054: 'The Chicago Sun, H. L. & H. P. Goodall, publishers, Union Stock Yards' | No street or number: printed only at the Union Stock Yards. |
| Der Landwirth und Hausfreund | p. 1054: 'The Landwirth & Hausfreund, published, 124 5th av' | Fifth Avenue's numbers are read only at the pooled rate and have no side, so the block face is not known. (The occupancy already carries this line as a business, reconstructed.) |
| The Little Corporal | p. 1054: 'THE LITTLE CORPORAL, John C. Miller, pub. 6 Custom House pl.' | Custom House Place is not drawn as a named street in the town, so the building is not known. |
| The Mechanic and Inventor | p. 1054: 'The Mechanic and Inventor (monthly), Thomas S. Sprague, editor, room 19, 154 Madison' | No front stands within reach of where the directory's numbering of the face puts No. 154 (the south side of Madison between Clark and LaSalle), so the building is not known. |
| The National | p. 1054: 'The National (monthly), National Life Ins. Co. publishers, 109 Monroe' | Monroe Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| The New Covenant | p. 1054: 'The New Covenant, The N. W. Universalist Pub House, pubs. 144 Madison' | Its address (144 Madison) reaches only ground where the town draws Farwell Hall (farwell_hall_1871), a structure with its own card, so no generated building stands there to carry the line. |
| The Prairie Farmer | p. 1054: 'The Prairie Farmer, published weekly, Prairie Farmer Co. pubs. and props. 112 Monroe' | Monroe Street's numbers are read only at the pooled rate and have no side, so the block face is not known. (The occupancy already carries this line as a business, reconstructed.) |
| The Reporter | p. 1054: 'The Reporter, Nichols & Co. pubs. 20 N. Clark' | North Clark Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| The Spectator | p. 1054: 'The Spectator, J. H. & C. M. Goodsell, pubs. 156 and 158 Washington' | Its address (156 and 158 Washington) reaches only ground where the town draws the Union National Bank Building (union_national_bank_building_1871), a structure with its own card, so no generated building stands there to carry the line. |
| The Standard | p. 1054: 'The Standard, Church & Goodman, editors and proprs. 110 Dearborn' | Its address (110 Dearborn) reaches only ground where the town draws the Chicago Times building (chicago_times_building_1871), a structure with its own card, so no generated building stands there to carry the line. |
| The Sunday School Helper | p. 1054: 'The Sunday School Helper, S. A. Briggs, editor, 144 Madison' | Its address (144 Madison) reaches only ground where the town draws Farwell Hall (farwell_hall_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Young Pilot | p. 1054: 'Young Pilot (monthly), Franklin H. Tinker, pub. room 7, 148 Madison' | Its address (148 Madison) reaches only ground where the town draws Farwell Hall (farwell_hall_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Brevoort House | p. 1030: 'Brevoort House, G. A. Farnham, propr. 5th av. sw. cor. Monroe' | Its address (5th av., sw. cor. Monroe) reaches only ground where the town draws the Giles & Acton works (works4007_giles_acton_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Massasoit House | p. 1031: 'Massasoit House, C. S. Munson, Clark & Co. proprs. S. Water, sw. cor. Central av.' | Central Avenue is not drawn in the town, so the corner is not. |
| Eagle Hotel | p. 1030: 'Eagle Hotel, W. P. Ellison, propr. Kinzie, nw. cor. W. Water' | West Water Street is not drawn in the town, so the corner is not. |
| Rock Island R. R. House | p. 1031: 'Rock Island R. R. House, J. Kundinger, propr. Pacific av. se. cor. Van Buren' | Pacific Avenue is not drawn in the town, so the corner is not. |
| Allen House | p. 1030: 'Allen House, C. E. Shaw, propr. 54 and 56 Sherman' | Sherman Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| American Hotel | p. 1030: 'American Hotel, Thomas McDonald, propr. 105 and 107 N. Water' | North Water Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Arctic House | p. 1030: 'ARCTIC HOUSE, Schreiber & Rommel, proprs. 95 and 97 Canal' | The line prints no division (North or South Canal), and both are numbered only at the pooled rate with no side, so neither the block face nor the building is known. |
| Baltimore House | p. 1030: 'Baltimore House, F. C. Freyholz, propr. 64 N. Canal' | North Canal Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Barnes House | p. 1030: 'Barnes House, W. K. Swallow, propr. Randolph, cor. Canal' | Printed at a corner without its quarter, so which of the four corners is not known. |
| Blenis House | p. 1030: 'Blenis House, Louis Blenis, propr. 27 and 29 W. Randolph' | West Randolph Street's numbers are anchored but have no side, so the block face is not known. |
| Blue Island House | p. 1030: 'Blue Island House, N. Till, propr. 76 Sherman' | Sherman Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Burlington House | p. 1030: 'Burlington House, Levi Pritchard, propr. 680 S. Canal' | South Canal Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Chicago Bethel Home | p. 1030: 'Chicago Bethel Home, B. Frankland, gen. supt. 112 and 114 Franklin' | Franklin Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Clarendon House | p. 1030: 'CLARENDON HOUSE, J. R. Long & Co. proprs. 152 N. Clark' | North Clark Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Cleveland House | p. 1030: 'Cleveland House, A. Hendrich, propr. 34 Kinzie' | Already named on its building's card: the occupancy carries this line as that building's business (placed by Kinzie Street's numbering from one anchor). |
| Denmark and Sweden | p. 1030: 'Denmark and Sweden, R. Lansing, propr. 126 Van Buren' | Van Buren Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Desplaines House | p. 1030: 'Desplaines House, H. F. Mahler, 129, 131 and 133 W. Lake' | West Lake Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Donegana Hotel | p. 1030: 'Donegana Hotel, Newman & Downs, proprs. 412 Clark' | No. 412 is 253 numbers past the last number the book anchors on Clark Street (No. 159), too far to read on at the anchors' rate (round 3 found No. 441 a block out that way). |
| Eagle House | p. 1030: 'Eagle House, Christian Pfeiffer, propr. 93 S. Canal' | Already named on its building's card: the occupancy carries this line as that building's business (placed by South Canal Street's pooled rate, reconstructed). |
| French Hotel | p. 1030: 'French Hotel, B. Janssens, propr. 37 and 39 Kinzie' | Kinzie Street's numbers rest on one anchor and the numbering's origin, with no side, so the block face is not known. |
| German Hotel | p. 1030: 'German Hotel, Charles Praegef 103 Kinzie' | Already named on its building's card: the occupancy carries this line as that building's business (placed by Kinzie Street's numbering from one anchor). |
| Girard House | p. 1030: 'Girard House, I. Halloran, propr. 2 and 4 S. Water' | South Water Street's numbers are anchored but have no side, so the block face is not known. |
| Hampshire House | p. 1030: 'HAMPSHIRE HOUSE, George Baxter, propr. 270 and 272 N. Union' | North Union Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Hatch House | p. 1030: 'Hatch House, John T. Corcoran, propr. 29 and 31 N. Wells' | North Wells Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Hotel Denmark | p. 1031: 'Hotel Denmark, A. Westergaard, propr. 7, 9 and 11 Milwaukee av.' | Milwaukee Avenue's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Hotel Garni | p. 1031: 'Hotel Garni, Ibach & Schick, propr. 73 and 75, 5th av.' | Fifth Avenue's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Howard House | p. 1031: 'Howard House, M. E. Collins, propr. 280 State' | No. 280 is 104 numbers past the last number the book anchors on State Street (No. 176), too far to read on at the anchors' rate. |
| Huber House | p. 1031: 'HUBER HOUSE, J. P. Niederhofer, propr. 106 and 108 N. Clark' | North Clark Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Jaques Hotel | p. 1031: 'Jaques Hotel, James Jaques, propr. 183 W. Lake' | West Lake Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Madison House | p. 1031: 'Madison House, J. Latham, propr. 124 and 126 W. Madison' | West Madison Street's numbers are anchored but have no side, so the block face is not known. |
| Maulton House | p. 1031: 'Maulton House, J. H. Maulton, propr. 22 and 24 N. Wells' | North Wells Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Michigan Southern House | p. 1031: 'Michigan Southern House, 46 Sherman' | Sherman Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| North Western Hotel | p. 1031: 'North Western Hotel, R. Hannigan propr. 82, 84 and 86 W. Water' | West Water Street is not drawn in the town, so the building is not known. |
| Orient House | p. 1031: 'Orient House, Danolds & Grant, proprs. 285 State' | No. 285 is 109 numbers past the last number the book anchors on State Street (No. 176), too far to read on at the anchors' rate. The OCR reads the number as 985, and the occupancy places its listing by that misreading; the page image prints 285. |
| Rock Island House | p. 1031: 'Rock Island House, F. Schneider, propr. 52 Sherman' | Sherman Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| San Francisco House | p. 1031: 'SanFrancisco House, E. Raushert, propr. 42 Sherman' | Sherman Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Schaumberg Hotel | p. 1031: 'Schaumberg Hotel, Henry Hannening, propr. 110 and 112 W. Lake' | West Lake Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| St. Caroline's Court | p. 1031: 'St. Carolines Court, Almon C. Messenger, prop. Elizabeth, bet. Randolph and Washington' | No number and no side: printed only as on Elizabeth Street between Randolph and Washington. |
| Transit House | p. 1031: 'Transit House, Union Stock Yards' | No street or number: printed only at the Union Stock Yards. |
| Union Hotel | p. 1031: 'Union Hotel, J. P. Morast, propr. 100 W. Water' | West Water Street is not drawn in the town, so the building is not known. |
| Union House | p. 1031: 'Union House, Osgood & Colquhoun, proprs. Canal, cor. Madison' | Printed at a corner without its quarter, so which of the four corners is not known. |
| Union Pacific Hotel | p. 1031: 'Union Pacific Hotel, J. S. Gaytes, 38 and 46 Pacific av.' | Pacific Avenue is not drawn in the town, so the building is not known. |
| Western Eagle | p. 1031: 'Western Eagle, J. Burbash, propr. 38 Kinzie' | Kinzie Street's numbers rest on one anchor and the numbering's origin, with no side, so the block face is not known. |
| William Tell House | p. 1031: 'William Tell House, Hennes & Voll, proprs. 84 Sherman' | Sherman Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Wright's Hotel | p. 1031: 'Wrights Hotel, Edward Harity, propr. 16 and 18 N. Wells' | North Wells Street's numbers are read only at the pooled rate and have no side, so the block face is not known. |
| Broadway House | p. 1030: 'Broadway House, M. C. Stender, propr. 830 State' | Already named on its building's card: the occupancy carries this line as that building's business (placed by State Street's anchored numbering). |
| Brighton House | p. 1030: 'Brighton House, J. L. Baker, propr. Archer av. cor. Western av.' | Printed at a corner without its quarter, so which of the four corners is not known. |
| Cottage Grove Hotel | p. 1030: 'Cottage Grove Hotel, M. Crean, propr. Cottage Grove av. cor. 32d' | Printed at a corner without its quarter, so which of the four corners is not known. |
| Douglas House | p. 1030: 'Douglas House, M. Carr, propr. Vincennes av. cor. Douglas pl.' | Printed at a corner without its quarter, so which of the four corners is not known. |
| Farmers Hotel | p. 1030: 'FARMERS HOTEL, John Kessel, propr. 192 W. Randolph' | West Randolph Street's numbers are anchored but have no side, so the block face is not known. |
| Chicago Library Association (round 3) | p. 48: 'CHICAGO LIBRARY ASSOCIATION—Library and reading room 50 LaSalle.' | Its address (50 LaSalle) reaches only ground where the town draws Metropolitan Hall (metropolitan_hall_1871), a structure with its own card, so no generated building stands there to carry the line. |
| W. A. Hettich (round 3) | p. 982: 'Hettich W. A. 135 Randolph' | Its address (135 Randolph) reaches only ground where the town draws the Sherman House (sherman_house_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Medicated Sulphur and Vapor Baths (round 3) | p. 982: 'MEDICATED SULPHUR AND VAPOR BATHS, Joel Prescott, M. D. 175 Madison' | Its address (175 Madison) reaches only ground where the town draws the Cummings & Hagane works (works4007_cummings_hagane_1871), a structure with its own card, so no generated building stands there to carry the line. |
| John Becker (round 3) | p. 982: 'Becker John, Clark, ne. cor. Randolph' | Its address (Clark, ne. cor. Randolph) reaches only ground where the town draws Baker's Wood Engraving Rooms block (randolph_front_west_of_woods_museum_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Petillon Bros. (round 3) | p. 982: 'Petillon Bros. Dearborn, se. cor. Madison' | Its corner is the Tribune building's: the same directory prints the Chicago Tribune at 'Dearborn, se. cor. Madison' (p. 1054), and the Tribune building is drawn as a structure of its own (tribune_building_1871) with its own card. |
| City National Bank (round 3) | p. 980: 'City National Bank, A. D. Reed, pres. A. B. Miner, asst. cash. 156 Washington' | Its address (156 Washington) reaches only ground where the town draws the Union National Bank Building (union_national_bank_building_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Commercial National Bank (round 3) | p. 980: 'COMMERCIAL NATIONAL BANK, H. F. Eames, pres. M. D. Buchanan, cash. 55 Dearborn' | Its address (55 Dearborn) reaches only ground where the town draws the bank and railroad-office block, 51 to 55 Dearborn (dearborn_51_55_block_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Germania Bank (round 3) | p. 980: 'GERMANIA BANK, C. Knobelsdorff, pres. W. J. Haller, cash. 40 Clark' | Its address (40 Clark) reaches only ground where the town draws the Exchange Bank Building (exchange_bank_building_1871), a structure with its own card, so no generated building stands there to carry the line. |
| National Loan & Trust Co. (round 3) | p. 980: 'NATIONAL LOAN & TRUST CO., George C. Smith, pres. Lester Bradner, jr. vice pres. W. H. Park, cash. 92 LaSalle' | Its address (92 LaSalle) reaches only ground where the town draws the Merchants' Insurance Company's Building (merchants_insurance_building_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Union Insurance & Trust Co. (round 3) | p. 981: 'UNION INSURANCE & TRUST CO., Stephan W. Rawson, pres. Wm. B. Hoswell, cash. 133 Dearborn' | Its address (133 Dearborn) reaches only ground where the town draws the Tribune building (tribune_building_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Great Western Telegraph Co. (round 3) | p. 1102: 'Great Western Telegraph Co. D. A. Gage, pres. J. R. Doolittle, jr sec. A. H. Bliss, gen. supt. 84 LaSalle' | Its address (84 LaSalle) reaches only ground where the town draws the State Savings Institution (the Bee Hive) (bee_hive_bank_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Pacific & Atlantic Telegraph Co. (round 3) | p. 1102: 'Pacific & Atlantic Telegraph Co. office, 91 Clark' | Its address (91 Clark) reaches only ground where the town draws Hooley's Opera House (hooleys_opera_house_1871), a structure with its own card, so no generated building stands there to carry the line. |
| Western Union Telegraph Co. (round 3) | p. 1102: 'Western Union Telegraph Co. R. C. Rankin, manager, 94 and 96 LaSalle' | Its address (94 and 96 LaSalle) reaches only ground where the town draws the Merchants' Insurance Company's Building (merchants_insurance_building_1871), a structure with its own card, so no generated building stands there to carry the line. |
