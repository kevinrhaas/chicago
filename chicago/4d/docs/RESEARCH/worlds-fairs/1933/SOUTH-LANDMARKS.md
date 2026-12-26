# South Side landmarks, July 1933 (T-4401)

Seven named buildings now stand on the South Side around the fair. Each is
drawn from photographs, and its plan comes from the City of Chicago Building
Footprints. Data: `tools/south_landmarks_1933.py` (installed through
`care_1933.install`, so the block fill leaves its ground free). Drawing:
`renderers/web/js/south-landmarks-1933.js`. Check: `tools/test_south_landmarks_1933.py`.
Each one can be clicked. Its card shows the history and sources, and the
photographs are listed on the Images tab.

## Registration

The plans are City of Chicago Building Footprints (`syp8-uezg`), projected to
EPSG:26916 and shifted by (447072.7, 4637395.8), as in MIDCITY.md. Checked on
the Old Colony Building, the recipe puts 362038 at (735.7, −1127.3) against
MIDCITY's (736, −1127). The project's South Side streets were traced from the
1926 USGS sheet and sit a few metres off the modern grid. Where a footprint
crossed a drawn street plus its 2.2 m margin, the building was moved, never
cut:

| Building | Footprint | Adjustment |
| --- | --- | --- |
| Lakeside Press | 838359 | Clipped to the drawn block: the nub north of the drawn 21st Street and the small Calumet annex are dropped |
| Quinn Chapel | 882027 | 2 m east of the drawn Wabash ribbon |
| Overton Hygienic | 419128 | 3.5 m north of the drawn 36th Place |
| Chicago Bee | 420309 | none |
| Eighth Regiment Armory | 417715 | none |
| Olivet Baptist | 855875 | none (simplified to three rectangles) |
| Victory Monument | none (an object, not a building) | Placed in the boulevard parkway just south of 35th. The NR form puts it on the median. The real centreline is about e 1683; the project draws South Park as one 10.5 m ribbon at e 1707, so the monument stands 17 m west of that ribbon |

## The buildings and their pictures

| id | Stood on 1 July 1933 | Pictures read (data/sources) | What is estimated |
| --- | --- | --- | --- |
| `lakeside_press_1933` | Built 1912–29. NR form: it "retains its 1929 appearance" | `commons_calumet_plant_photos_2008` (A tower, B tower and long front, C tower base, D piers and spandrels). Text: `nrhp_calumet_plant_donnelley_1983` | Storey heights (ground 5.8 m, then 7 floors to a 37.5 m parapet; tower 62 m to its roof), bay width 6.1 m, sash colour (photographed green, kept), the court, and the omitted lettering |
| `eighth_regiment_armory_1933` | Built 1914–15 | `commons_eighth_regiment_armory_1915` (Chicago Daily News, 25 June 1915: front with crenellated towers, drill hall wall). Text: `nrhp_eighth_regiment_armory_1986` | The plan inside the footprint: the photo shows the pale drill-hall gable end facing south close behind the brick front, and the NR text says the hall spans nearly the full depth, so the hall is drawn in the south 30.4 m behind a 4.2 m brick range on Giles, with three-storey offices to the north; that split, the ridge direction (north–south, from the gable), the south extent (the modern footprint is used whole and may include later work) and the heights are estimates |
| `overton_hygienic_1933` | Built 1922–23 | `commons_overton_hygienic_2008` (State Street front and 36th Place side). Text: `nrhp_overton_hygienic_1986` | Shopfront divisions; window groups simplified to 2-2-3-3-3-2-2 on State Street; brick colour taken from the restored photograph, though the NR calls it yellow-brown wire-cut |
| `chicago_bee_1933` | Built 1929–31 | `commons_chicago_bee_2007` (file 3: the whole State Street front; file 1: the black and gold doorway). Text: `nrhp_chicago_bee_1986` | 8 bays of paired windows (the photo shows about 15 to 16 windows a floor). Brick annex at the south end: its 1933 state is unknown |
| `quinn_chapel_1933` | Built 1891–92, "virtually unchanged" (NR 1979) | `commons_quinn_chapel_2013` (from 24th and Wabash). Text: `nrhp_quinn_chapel_1979` | T-4623: rebuilt from the photograph, see "The two churches" below. The south and east sides are estimated |
| `olivet_baptist_1933` | Built 1874–76; Olivet's from 1918 | `olivet_corner_1942` (31st and South Park, with the steeple), `negro_in_chicago_1922_olivet` (1922 plate). Text and modern views: `preservation_chicago_olivet` | T-4623: rebuilt from the photographs, see "The two churches" below. The south and east sides are estimated |
| `victory_monument_1933` | Dedicated 1928. The doughboy on top was added in **1936**, so it is left off | `commons_victory_monument_2007`. Text: `nrhp_victory_sculpture_1986` | Height 8.8 m; the rest scaled from the photograph (T-4437): a plain base 4.6 m across and 1.7 m high, a moulded step, the drum 3.1 m across, four niches 2.2 m wide and 4 m high, fluted pilasters between, a frieze of carved panels and a moulded cornice. Granite and bronze take the fair's stone and metal finishes. **The relief figures (a soldier, a mother, Columbia) and the eagle are not modelled**: each niche shows its bronze ground. No figure in this project is made of boxes, and none is ready for a bronze relief |
| `chicago_coliseum_1933` (T-4421) | Built 1899–1900; in use to 1971 | Plan and heights: `sanborn_1911_chicago_v3_sheet_12` (hall "65' to top", annex 40 ft, storage 20 ft, tower 60 ft, the front on Wabash). Picture: `commons_chicago_coliseum_lawrence_c1906` (the Wabash front from the north-west). Text: `wikipedia_chicago_coliseum` | The plan is registered to the drawn 100 ft Wabash Avenue (front on its east line) and to 14th Street (the hall's north wall 146.5 m south of 14th's south line). Estimated: eave 12.5 m and the roof's curve, the stone front 6.8 m, the towers' radii and heights (only the 60 ft tower is on the sheet), the arched windows and gables, the colours (the photograph is black and white), and its 1933 state (the photograph is c. 1906). A paved forecourt meets the walk, as in the photograph |
| `binga_arcade_1933` (T-4426) | Bank 1924, arcade 1929 (IIT; the 1950 sheet says built 1928); the arcade was demolished in 1965 | Plan: `sanborn_1950_chicago_v4_sheet_76` (the 35th St. Arcade Bldg., about 125 by 52 ft, five storeys and basement; the bank north of it, 23 ft wide, two storeys at the front). Pictures: `iit_binga_arcade_arf_offices` (IIT Archives 1998.199_BB-01, 1946, the corner from the south-east; 1998_199_SS3-01, the bank front from above) | Drawn by eye to the photographs (gaps-3b) and graded attested. Estimated: the colours (black-and-white photographs), the storey heights (21 m to the parapet), the flattened ornament, and the 1933 state (the photographs are from 1946 and later). No camera has been solved yet. T-4437: its plain brick side and rear walls take the South Side's brick courses (south-walls-1933.js), and Go to stands on the State Street walk facing its front, not on the lawn behind it |

The photographs were read at 1280 px. No camera was solved into
`data/reference_views/` this round, and no `photo_match.mjs` comparison was
run. Each model was checked by eye against its picture in the T-4401 shots
(`/mnt/project-files/1933-round/T-4401/`). The image gate is still open for
all seven (see leftovers). The Coliseum (T-4421) was checked by eye against the
Lawrence photograph in `/mnt/project-files/1933-round2/T-4421/`; no camera was solved. T-4426 solved a camera on that photograph
(`data/reference_views/chicago_coliseum_1933/lawrence_c1906.json`, rms 4.2 px). The building is
drawn by `south-landmarks-1933.js` and has no committed GLB, so
`tools/export_landmark_review_1933.mjs` writes a review GLB into the untracked
`.landmark-review/` for `photo_match.mjs --glb`. The Coliseum was rebuilt until the side-by-side
showed nothing a visitor would notice (`docs/RESEARCH/photo-match/chicago_coliseum_1933/`).
Through the camera the photograph puts the clerestory's top at 24.9 m, about 5 m above the
sheet's "65' to top" plus its 6 ft raise. The photograph is followed and the disagreement is
written in the camera's solve. `image_gate.mjs` still reports "no GLB in assets/manifest.json"
for it, because the gate looks for a manifest GLB.

## The two churches (T-4623)

`renderers/web/js/south-churches-1933.js`; check `tools/test_south_churches_1933.mjs`. The plans in
the table above are unchanged. Heights and openings were read through a camera fitted by least squares
to one photograph of each church, with the footprint's length and width as the scale. The cameras
are working fits, not committed reference views, so the image gate stays open for both.

| | Quinn Chapel | Olivet Baptist |
| --- | --- | --- |
| Photograph fitted | a modern view from 24th and Wabash (WBEZ's page on the church); checked against `commons_quinn_chapel_2013` | the modern corner view on `preservation_chicago_olivet`; the lost steeple from `olivet_corner_1942` |
| Corner tower | 5.5 m square, 26.3 m to the eaves (it was 8 by 7.5 m, 26.5 m), roof to 30.4 m (34 m) | 7 m square, string at 6.9 m, parapet 21.9 m; octagon to 27 m; steeple to 48.8 m (documented 160 ft) |
| Street gable | apex 25.2 m (19.5 m) | apex 24.4 m; the main roof runs unbroken down to an aisle eave of 8.8 m (13 m) |
| Second tower | 20.1 m, roof to 24.4 m | 12.1 m, slate wedge to 20 m |
| Side street | five tall windows, four buttresses, five dormers, a small tower (15.3 m) and a gabled bay (15 m) | gabled bay 15.3 m, four lancets, Sunday school 12.8 m with a gable to 17.1 m |

**Olivet's steeple.** The view credited to the Chicago Daily News, 23 May 1942, shows the steeple standing, with
motor cars of about 1940 at the kerb. It stood on 1 July 1933. The present light steeple is a replacement.

**Not seen in any picture:** the south and east sides of both. Quinn's are common brick (the NR form
says "brick and rusticated gray-stone"); Olivet's repeat the stone and openings of its north side.

## The halls redrawn in their materials (T-4623, round 10)

**Why the Coliseum still read flat.** T-4426 matched the Coliseum's shape to the Lawrence photograph, but the landmark
module gave every wall one plain colour. The brick shader ran only on walls that asked for it (the Binga Arcade's
sides), and never on Light. The photo match compared a GLB of plain colours, so it could not show the fault.

Five buildings are now drawn by `south-halls-1933.js`, one mesh each, on Light as well as Full: the Coliseum, the
Eighth Regiment Armory, the Lakeside Press, the Overton Hygienic and the Chicago Bee. One shader lays rock-faced ashlar,
brick, cut stone, carved terra cotta, roofing and windows (a reveal, sash or steel bars, doors, glass that throws back the
sky by day and is lit by night). Plans and records are unchanged. Check: `tools/test_south_halls_1933.mjs`.

| id | Read again from its photograph | Changed from the earlier drawing |
| --- | --- | --- |
| `chicago_coliseum_1933` | `commons_chicago_coliseum_lawrence_c1906` | Four segmental-headed doors up steps with stone buttresses; peaked gables over the hall's windows (they were round), with three small arched windows below each, not five; a full stepped gable; corbelled tower crowns; stacked crenellated terraces and a smooth stone panel round the main arch; COLISEUM on its board; flagpoles. The hall's west wall is buff brick: it prints nearly as light as the stone, while the red chimney prints dark. The block that stood for the eagle is gone; only its pedestal is drawn |
| `eighth_regiment_armory_1933` | `commons_eighth_regiment_armory_1915` | Round banded turrets (they were square) either side of the arched entrance, a niche gable between them, two bays south and three north, arched ground-floor windows, a stair bay with its door, and the drill hall's pale gable across the whole depth with its fire escape |
| `lakeside_press_1933` | `commons_calumet_plant_photos_2008` (A, B, D) | The arch closes the seventh storey, not the eighth, which has square-headed lights above it; steel sash with its small panes; a limestone lintel band with medallions; the tower's three window stacks, balcony and arched stages |
| `overton_hygienic_1933` | `commons_overton_hygienic_2008` | Paired windows on two floors and rows of four on the top floor; three-light corner pavilions; the name panel; white shop surrounds and the State Street entrance |
| `chicago_bee_1933` | `commons_chicago_bee_2007` (file 3) | Fifteen windows a floor in their real grouping (1, 3, 2, 3, 2, 3, 1), reeded and carved green panels, the reeded band, the black and gold base, three shops and four doors |

Estimated: see L-1933-coliseum-front-4623, L-1933-eighth-armory-front-4623, L-1933-lakeside-press-front-4623,
L-1933-overton-front-4623 and L-1933-chicago-bee-front-4623. No new source was added.

## Michael Reese Hospital, 1 July 1933 (gaps-3b)

Eight records, from the Sanborn vol. 3 sheet 128 in its 1911 edition (`sanborn_1911_chicago_v3_sheet_128`) and as corrected to 1950 (`sanborn_1950_chicago_v3_sheet_128`). The 1950 sheet prints most buildings' dates. Anything it dates after July 1933 is left off; what it leaves undated is taken from the 1911 sheet.

| id | Date (sheet) | Storeys | Notes |
| --- | --- | --- | --- |
| `michael_reese_hospital_1933` | built 1905–06 (1950); traced on the 1911 sheet | 6½ | Brick and tile fireproof. The 1943 north wing on Ellis, the 1950 cold storage and the 1941 east block are later and left off |
| `reese_surgical_building_1933` | built 1925–27 | 3 | Concrete frame, brick walls. Clipped where it meets the main building |
| `reese_nurses_school_1933` | 1923 (7 storeys); wing to 28th St 1930 (8); auditorium (1) | 7, 8, 1 | The 1945 nurses' home on Cottage Grove is left off |
| `reese_dispensary_1933` | 1st and 2nd storeys 1928; 3rd–4th 1939; 5th–6th 1948 | 2 | |
| `reese_hahnemann_home_1933` | on both sheets | 3½, 2 | Nurses' home of the Hahnemann Hospital |
| `reese_power_house_1933` | 1911 sheet | 4, 3, 2 | A nurses' home, the shops and the dynamo room with a 165 ft concrete chimney. By 1950 a boiler room with a 200 ft brick chimney stood here, undated; the 1911 range is shown |
| `sarah_morris_hospital_1933` | built 1911 | 5 (lecture hall 2) | |
| `meyer_house_1933` | (1925) | 5 | |

**Registration.** Each scan is laid on the model by the north-east corner of the drawn Cottage Grove Avenue and 29th Street (their 66 ft building lines). It is turned so 29th Street runs east-west (1950 −0.38°, 1911 +0.32°) and scaled by the sheet's own bar (6 scan pixels a foot). The two tracings agree within 1.5 m at the main building's south-east corner. The sheet's Lake Park Avenue falls within 7 m of the drawn one at 29th Street.

The 1926 ink drew a straight avenue through the hospital (`south_side_08`). From 28th to about 31st Street it now follows the sheet's line of Ellis Avenue. Lake Park Avenue (`south_side_37`) now follows the sheet from 27th to 29th Street. Both are redrawn through the `streets` table in `south_landmark_sites.json`, which `fair_mainland_1933.streets()` reads, and now carry their names.

**The pictures (T-4623).** An earlier pass found no photograph. Three pictures now stand behind the fronts:

- *Main building:* the Curt Teich card in the Library of Congress (`loc_teich_michael_reese_1950`), from the 29th and Ellis corner. It shows six rows of single sash over a stone base, a stone course over the ground storey, thin courses at the sills, small square lights in the frieze, a dentil course and a pale coping. Between the splayed wings stands a three-bay pavilion with carved panels under its windows, a pierced yellow screen in the frieze, and a stone porch lettered MICHAEL REESE HOSPITAL. The card is about 1950 and retouched, so its grey-green brick is not taken as evidence; the tan-brown is an estimate.
- *Sarah Morris:* the photograph in Gordon's history (`hektoen_sarah_morris_hospital`): pale rough brick on a tall stone base with cellar lights, single sash, half-round iron balconies at the top-floor rooms and over the door, a dentilled cornice and a high plain parapet. Its door stood on a cut corner. The 1950 sheet's outline shows none, so the door is set on 29th Street beside the corner and the footprint is unchanged. The text gives the opening as 1913; the sheet dates the building 1911.

**What is estimated.** Every Reese record stays graded inferred. The surgical building, nurses' school, dispensary, Hahnemann home, power house and Meyer House have dates, storeys and construction from the sheets and no picture: their fronts are those of plain Chicago hospital buildings of their dates (paired sash under stone heads for the 1920s blocks; arched two-over-two sash for the older home). Also estimated: storey heights, the sides no picture shows, the brick colours, the door cases and their lettering off the main building, and the chimney's size. 28th Street is not drawn. The court in front of the porch is kept clear of the lot model's houses, as the card shows it open to the corner.

**The dashes over Reese (finding 33-74).** The two audit cameras at (1928, -5001) and (1842, -4928) stand inside Sarah Morris Hospital and the nurses' school. The walls were drawn from outside only, so from within they vanished, and what remained against the sky was the backs of the projecting window sills (short dashes) and of the stone band (the long line). Walls are now drawn from both sides and the sills and courses have no backs; `tools/test_south_hospitals_1933.mjs` holds this.

## Mercy Hospital and St. Joseph's Home (T-4623)

Plans and storeys are in `tools/care_1933.py`; the drawing is `south-hospitals-1933.js`, with the Reese buildings.

**Mercy.** A postcard of about 1910 (`glessner_house_mercy_postcard_c1910`), from 26th Street and Calumet Avenue, shows the old building: red brick on a stone cellar storey, three rows of round-headed sash under pale hoods, gabled pavilions with raked stone copings, a slate mansard with dormers, a hip-roofed belvedere with an arcade and a cross, and a columned porch up a flight of steps. The sheet's height for these parts is read as the top of the mansard, so the eave stands 3.05 m below it. The wards behind are dated or outlined on the 1950 sheet but shown in no picture read here: arched sash for the older wards, paired sash and a bold cornice for the Prairie Avenue wing, steel sash for the 1932 X-ray building are estimates of their time. The Prairie Avenue door and its lettering are estimated, at the directories' address.

**St. Joseph's Home (the old Soldiers' Home).** The City's landmark page (`chicago_landmarks_soldiers_home`) gives the Italianate core of 1864 and its additions. Its page refused this round, so the fronts were read from a photograph of about 2018 in the Digital Research Library of Illinois History Journal (drloihjournal.blogspot.com; read, not indexed): pale painted brick, round-headed openings under tan hoods, a corbel table and bracketed cornice, tall chapel windows on the second level of one 35th Street front, a low gable with a cross over it, and a recessed door between the fronts. The rear wings' openings and the paint's colour in 1933 are estimated.

## Giles Avenue (T-4421)

Giles (Forest until 1922) Avenue is drawn from 35th to 39th Street, from the Sanborn 1912
vol. 4 sheets 79 and 118 (`south_side_giles`, in
`data/traces/century_progress_1933/giles_avenue_1933.json`): the armory's front on its east
line, carried south parallel to Prairie. There is no 36th Street on those blocks (35th to 37th
is one block). The generated lots now face it, clear of its line.

## Left for later

- **Victory Monument reliefs (T-4572).** The four panels are still drawn as their bronze
  ground only, now in statuary brown inside a raised bronze frame (the earlier blue-grey read
  as glass), on a drum turned in 48 sides (32 on Light). No figures are modelled. A search on
  2026-12-24 found no photograph of the panels that the project may build from: the Commons
  photograph already in the index (`commons_victory_monument_2007`) is marked
  `check_required` and is a cross-check only; the National Register photograph of 1984
  (National Archives, NAID 28891044) is catalogued "copyright not evaluated" and was not
  opened, so what it frames is not known; the Smithsonian art inventory lists the monument,
  and no image was taken from it. None of the three was added to the index. What the index holds of the panels (the 1986 form: four bronze relief
  plaques by Leonard Crunelle; the Commons photograph's reading: a soldier, a mother, Columbia
  and an eagle) names the subjects but gives no pose, so no figure is modelled from it. To
  finish: a dated, rights-cleared photograph of each panel taken square on.
- **Binga Arcade camera.** The 1946 photograph (IIT 1998.199_BB-01) has no solved camera yet. It shows the corner whole, so a solve and a `photo_match.mjs` comparison would close the image gate.
