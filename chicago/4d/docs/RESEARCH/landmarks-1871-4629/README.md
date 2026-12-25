# 1871 landmarks from the walkthrough audit (T-4629)

The owner's audit of 1871 (2026-12-24, dev c8e2522, desktop, Full, Sunday 8 October 16:00) found
six named places wanting. Each was looked at again on dev e870ec1f0 and showed as the audit said.
This folder holds the generator of the three new structure records (`records.py`; run it to
write them, `--check` to compare) and this account of what each was built from.

## Cathedral of SS. Peter and Paul (71-42)

*Audit:* "a plain stone box with a stretched texture and leaning windows, with no tower".

- **The Land Owner, September 1873**, a plate of churches: "Cathedral of Sts. Peter and Paul, cor.
  W. Washington and Peoria Sts. Rt. Rev. Henry J. Whitehouse, D.D., LL.D. and Rev. J. H. Knowles",
  signed Wallis (source `land_owner_1873_09_cathedral_ss_peter_paul_plate`; the plate's left half is
  committed in `data/sources/assets/landmarks_1871_t4629/`).
- **The cathedral had no tower.** The engraving draws a steep front gable with a gabled stone
  bell-cote on its apex, one pointed opening through it. The generic towered church T-3859 drew
  from the directory's words is withdrawn, and the ticket's "with its tower" is answered with the
  bell-cote the picture shows.
- Andreas, vol. 2: the Church of the Atonement built "a tasteful house of worship in 1854" at West
  Washington and Peoria streets; the vestry gave it to Bishop Whitehouse on 4 March 1861; it "was
  enlarged and improved in appearance, until it became one of the finest specimens of church
  architecture in the West". Edwards 1871: "Cathedral (Bishop's Church), W. Washington, cor. Peoria."
- Built against the engraving through a fitted camera
  (`data/reference_views/cathedral_ss_peter_paul_1871/`, side by side in
  `docs/RESEARCH/photo-match/cathedral_ss_peter_paul_1871/`). The first draft was 14.6 m across with
  the porch at the front's east end; read through the camera the front is 13.2 m across and the porch
  stands before the east half of the centre bay, and it was rebuilt so.
- *Not found:* a photograph; any measured size; the Peoria Street side and the south end.

## McCormick reaper works (71-50)

*Audit:* "plain two-storey brick sheds with one or two stacks".

- **Sanborn's 1868-9 atlas, sheet 13**, an inset of "C. H. McCormick & Bros. Reaper Works" (Digital
  Commonwealth IIIF `commonwealth:1j92gz84k`, region 100,3650,4000,1300; the sheet's scale bar of
  150 ft measures 666 px at full size, 0.1373 m to the pixel at the 2000 px reading). Seventeen
  buildings were read off it with their storeys and materials: the five-storey brick warehouse and
  paint shop, a frame store, the offices on North Water Street, wood shops, machine shops, the
  castings cleaning room, foundries, blacksmith shops, the cupola house, the chimney and two cupolas.
- The works stand east of Pine Street, about 100 m east of where the old massing stood beside Rush
  Street bridge. J. S. Kirk & Co.'s soap factory, which the sheet draws on the old spot, is not built.
- Chicago Tribune, 6 April 1859 (source `chicago_tribune_1859_04_06_mccormick_reaper_works`): the
  first building of 1846 "on the north side of the river, below Rush street bridge"; five buildings
  "of from two to five stories each"; the warehouse of 1858 of "Milwaukee brick"; a dock of about
  300 feet. Colbert and Chamberlin, p. 342: destroyed in the fire.
- *Reconstructed:* roof forms, windows, the stacks' heights, the lumber piles in the long court.

## North Chicago Rolling Mill (71-50)

*Audit:* "The rolling mill stands among leafy house lots."

- **Its site.** The old massing stood by the canal's island on a guess. Andreas places Clybourn's
  slaughter-house "south of the Bloomingdale Road and opposite the North Chicago Rolling Mills", and
  Edwards 1871 lists the Rolling Mill Primary School at "Ashland av. cor. Wabansia av.": the mill is
  on the west bank of the North Branch at Wabansia Avenue, on ground the 1871 plan leaves open.
- **Its buildings.** Andreas, vol. 2, pp. 674-675: Ward's mill of 1857; a second mill in 1864; a
  puddling department; burned in 1866 and rebuilt larger; the company chartered in 1869; "In 1870,
  two blast furnaces were added, at a cost of $250,000"; the first American steel rail rolled here
  on 24 May 1865.
- **No picture or plan of the mill before the fire was found** (the Encyclopedia of Chicago's entry
  has none; the University of Illinois's item is an advertisement of 1878; Chicago Illustrated has no
  plate of it). Its whole form is reconstructed from the kinds of building Andreas names.

## Yards and smoke

Both works had stood in a derived cinder yard (`works_yards_1871`) as research landmarks. As
structures they get authored grounds in `data/landmarks/research.json`
(`north_chicago_rolling_mill_yard_1871`, `mccormick_reaper_works_yard_1871`) and, at the reaper works,
lumber piles (`mccormick_reaper_works_lumber_1871`). A tower in a record may carry `smoke`
(`{kind, rate}`); `tools/build_landmarks.py` lists those as `smoke_stacks` in
`data/landmarks/1871.json`, and `renderers/web/js/stack-smoke-1871.js` draws the smoke. The scene's
day is a Sunday: the works' fires are banked (rates 0.25-0.35), the blast furnaces smoke fully.

## Great Central Depot (71-23)

*Audit:* "a plain cream box across a wide bare dirt lot".

The depot was already built to the 1863 stereograph (T-4024) and its shed opened (T-4157). The
start point stood on Michigan Avenue at Lake Street, looking east at the passenger house's west wall
across the yard's fences, with the shed out of sight. It now stands in the Illinois Central's
grounds south-west of the depot (local E 1215, N -200), looking at the stone front and the shed.

## Tribune start point (71-21)

*Audit:* "drops you in a two-metre alley facing a brick wall, with one view inside the wall".

The Great Fire jaunt's stand `fire_tribune` was at local E 683, N -497, inside the block north-west
of the crossing. It is now on the walk at the crossing's north-west corner (E 700.5, N -523.5),
looking at the Tribune building on the south-east corner
(`docs/RESEARCH/jaunt-great-fire-3691/build.py`).

## Old City Cemetery (71-51)

*Audit:* "a bare field with a few dark slabs, and one tree crown sits on the ground with no trunk".

Colbert and Chamberlin, pp. 265-266, describe mounds and headstones in "a thick undergrowth of grass
and small oak trees". The graves now stand in rank grass (`old_city_cemetery_ground_1871`); the small
oaks are taller on clear stems (`tree-model.js` `quercus_alba_small`); and the clump that stood on the
Great Fire jaunt's cemetery stand, putting the visitor inside a crown, is moved 20 m off.

## Washington Square (71-52, a Check item)

*Audit:* "low black board walls beside the Washington Square paths".

T-3689 drew a dark board fence round the north part of the square from no source. T-3985 later laid
the whole square with its white fence on the true lines, which left the older south fence across
the square's middle. That fence is withdrawn from `data/structures/washington_square_1871.json`.

## Fabrics and the site's size

The published site has a size budget (`tools/validate.py`, 798 MiB) and stood 2 MiB under it.
Each landmark's web model carries its own copy of every texture it wears, so the three models
were first 0.8 to 1.15 MB apiece. They now wear fewer sheets:

- All three compositions carry `"finish": "plain_trim"`, a new finish of the landmark archetype
  that draws dressed stone (sills, lintels, copings, caps) in one flat colour, the dressed-trim
  sheet's own mean, in place of the sheet. That sheet's normal map was 433 KB in each model.
- Every McCormick shop and stack is the cream common brick the Tribune of 1859 gives the
  warehouse ("Milwaukee brick"); the atlas says only "brick", and pressed red face brick was
  not a works' walling.
- Washington Square's one unseen block is flat sod colour, so that record's model carries no
  sheet at all (2 KB, where the fence's was 109 KB).

The site published at 797.02 MiB with these in it.

## Left as found

- **Union Park (71-43):** the Tribune of 6 December 1868 gives it carriage drives, walks, a
  miniature lake, two iron and two rustic bridges and seats; none is drawn.
- **Grain elevators (71-32):** plain brown boxes.
- **Kirk's soap factory** on the reaper works' old spot.
