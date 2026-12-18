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
| `quinn_chapel_1933` | Built 1891–92, "virtually unchanged" (NR 1979) | `commons_quinn_chapel_2013` (from 24th and Wabash). Text: `nrhp_quinn_chapel_1979` | Eave 10.5 m, ridge 19.5 m, NW tower 26.5 m plus roof to 34 m, SW tower 19 m plus roof to 24 m; dormers and buttresses as simple blocks |
| `olivet_baptist_1933` | Built 1874–76; Olivet's from 1918 | `negro_in_chicago_1922_olivet` (1922 plate, from the north-west). Text: `preservation_chicago_olivet` (steeple about 160 ft) | The spire's survival to 1933 (no removal date found); eave 13 m, ridge 25 m, belfry and SW tower heights |
| `victory_monument_1933` | Dedicated 1928. The doughboy on top was added in **1936**, so it is left off | `commons_victory_monument_2007`. Text: `nrhp_victory_sculpture_1986` | Size: drum about 3.6 m across and 8.8 m tall, scaled from the photograph |

The photographs were read at 1280 px. No camera was solved into
`data/reference_views/` this round, and no `photo_match.mjs` comparison was
run. Each model was checked by eye against its picture in the T-4401 shots
(`/mnt/project-files/1933-round/T-4401/`). The image gate is still open for
all seven (see leftovers).

## Left for later

- **The Chicago Coliseum** (1513 S. Wabash, 1899–1900; closed 1971, demolished 1982). Two
  Commons pictures are in hand: the c. 1906 George R. Lawrence kite photograph
  (`ColiseumChicagoGeoRLawrenceExterior.jpg`) and a postcard view (`Chicago Coliseum.jpg`).
  The plan is not: neither the address nor the Wikipedia article gives the extent, and the
  project's Sanborn sheets (v3 sheets 20, 27, 28, 35, 87) do not cover 15th and Wabash. Next
  step: the Sanborn sheet for 14th Place to 16th Street, then build it from the Lawrence view.
- **Binga State Bank (1924) and Binga Arcade (1929)**, NW corner of 35th and State
  (10 W. 35th, demolished 1965; IIT building history). IIT's archive has photographs
  (repository.iit.edu), rights to be checked. The plan is unknown.
- **Michael Reese Hospital**, 29th and Ellis. The 1933 campus had several buildings and none
  survive. It needs Sanborn sheets and dated photographs.
- **Olivet's later spire.** If a source dates the steeple's removal before July 1933, drop the
  spire.
- **Giles (Forest) Avenue is not drawn.** The 1933 street network carries only the mapped
  routes, so the armory's front faces the generated back yards and sheds between Prairie and
  Calumet. Drawing Giles Avenue from 35th to 36th Street (or keeping its line clear of the
  generated lots) would give the front its street.
