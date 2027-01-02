# Whole years as tiles (T-3910, T-1474, T-1358)

A year of the web town, read out of the running web renderer as 200 m tiles, and brought
into one Unreal World Partition level that can be updated without being rebuilt.

```
node export_tiles.mjs --year 1835 --out <export>            # browser, needs a GPU
python3 tiles_bundle.py verify <export> --source <chicago/4d>
python3 run_tiles.py --engine <UE> --project-dir <project> --export <export> --source <chicago/4d>
python3 test_tiles_contract.py --engine <UE> --source <chicago/4d> --work <empty dir>
```

All in `renderers/unreal/web_slice/`. The web-slice tools beside them (one view, one place)
are unchanged; [GLB-CONTRACT.md](../GLB-CONTRACT.md), "Layers drawn at load", still rules:
the code that draws a layer is the code that exports it, and nothing is placed here.

## The export

| file | holds |
|---|---|
| `MANIFEST.json` | everything below, with sizes and digests; written last |
| `tiles/<key>/tile.glb` | the tile's merged meshes, one per layer and material |
| `tiles/<key>/ground.glb` | the ground's colour from above, and that of the layers draped on it |
| `tiles/<key>/instances.json` | placements of prototypes, and of building masters |
| `prototypes/<id>.glb` | a tree or plant once, one mesh for each of the web's detail levels |
| `materials/<id>.glb` | a shared material and its textures |
| `tiles/<key>/flora.json` | with `--flora`: one row for each plant of the corridor |

- **Tile `e<i>_n<j>`** covers east `[200i, 200i+200)`, north `[200j, 200j+200)` in local ENU
  metres. A triangle belongs to the tile of its centroid; one wider than 50 m that crosses a
  tile line is cut there. `outer` holds what lies past the measured ground.
- **Frame**: renderer world (x east, y up, z south, metres), relative to the tile's `origin`.
- **Prototypes and materials** are named by a hash of their own content. Placements are
  `[x,y,z, qx,qy,qz,qw, sx,sy,sz]`, with the web's tint `r,g,b` after them where it has one, and for a
  stand-in house then the seven numbers its painted front is drawn from (below).
- **The day is the scene's own.** The page is asked for no season, so it takes its date's, and
  an export is refused when the page's sun or leaves are of another day, or its sun stands more
  than 3 degrees from one worked out from the scene's date and hour and Chicago's latitude
  (`scene_day.mjs`, which does not read the page's code). `scene.shown` records what it showed.
  The first whole 1871 export asked for summer, and showed 15 July. `--sabotage season` asks for
  the wrong one, to test this.
- **Building masters** are not copied. A placement names the committed file under `assets/`,
  and `inputs` has its sha256.
- **The sward** is dealt by `flora.js` round a visitor, never over a town, so it is exported
  for a stated walk only: `--flora e0,n0,e1,n1,width`. An eye walks the corridor, `flora.js`
  deals at each step, and the web's own compiled vertex shader gives each plant its shape,
  with the wind at rest. Plants of nearly one shape share a prototype; `notes.flora` says how
  far that moves a leaf. The one corridor so far is 1835's river bank north of Hogan's store:
  `--tiles 0,-1,0,-1 --flora 113,-108,118,-42,60`, walked by `routes/marsh_corridor.1835.txt`.
  Each row of `flora.json` keeps the plant's shape set, its zone and its confidence. The web's
  deal draws from those and drops the species. For a grass, reed or sedge near the walk, and the
  head on it, `flora.js` still tells it for the same place (`nearField.deal`), and the row has it;
  for a forb, a rosette or a shrub it does not, and `species` is null. What the web's fragment
  shader does to a leaf's or a floret's colour (ribs, straw tips, the season of a flower head,
  the dark foot of a stem) is baked into the plant pictures and the corners' colours, as seen
  from near by; the web pales a floret farther off by about a tenth, these do not.
- **A year's ground plants** (T-4699) are packed beside a finished export and joined to it:
  `--plants 5` packs for five minutes, says how many tiles are left (exit 3), and the next run goes
  on; the one that finishes writes `plants/<tile>.bin` and the shared shapes. A plant is about 13
  bytes: a place, a turn, a size, a tint and the number of its shape; a card that turns to the visitor has two more, its ring. Nothing is placed or chosen
  here. The grasses, sedges and reeds are the web's own deal (`nearField.deal`), asked square after
  square; flowers, rosettes, shrubs and their heads are read from what the page draws, from above,
  since round a visitor on the ground it leaves out the plants that would touch him.
  `plants_year.js` holds the deal against the page's own drawing, plant by plant, in every tile.
  They differ at edges, where two communities meet, along water and at a step in the ground: the page draws near
  grasses from a grid of 12.5 cm squares, and the deal asks at the plant's own place. The packed file has the plant
  for its own place. `at_an_edge` counts those, `drawn_otherwise` any other, and a year with more than 1% of the
  latter is refused. `tile_sources.py` adds the files up again, kind by kind.
  The counts of flowers, rosettes, shrubs and heads are lower limits: in the densest places the web fills its own lists
  and drops the rest. 1835 has 68,773,457 plants in 903 MB.
  In the level one actor, tagged ChicagoPlants, holds an empty mesh for each shape, and `ChicagoPlants.cpp` stands
  up the plants near the visitor from the packed files. They cast no shadow and stop nobody; a level without that
  actor or without files is left alone. Wind is not included.
  A plant changes its level at the web's metres, however small it stands. The engine goes by the plant's own size, and most
  stand at a quarter to half of their shared mesh, so each shape brings the mean `size` of its plants, and the importer puts
  the levels further out by it (`instance_lod_distance_scale`). Without that a tuft's nearest level ended at 2 m instead of
  6.7, and a card then meant for 31 m and more stood from 8 to 12: dark posts on open sand. A single plant is still up to a fifth off.
  A plant nearer than `clear_m` to a walking visitor is not drawn, as on the web (`crowdsTheWalker`).
  A card's three blades are worked out in the surface with `flora.js`'s own sum (`import_plants.py`, `CARD`), its shade with them: the web keeps
  each blade at least about a third of a pixel to either side of its middle, so that a field of cards stays closed afar. Cut from a picture of the
  three blades, the same cards were thin spikes on bare ground, and half as bright as they should be, for that picture was black where it is cut away.
- **The ground's pictures** are drawn once each, from a page opened with `warm=0`: otherwise
  the web leaves a mesh out of a draw while its program is built for a new kind of target
  (`program-warm.js`). Each draped layer is then drawn again without that layer. An empty
  picture, or a layer whose absence changes no pixel, stops the export before a file is
  written; `notes.bakes` keeps the counts. `--sabotage <layer|warm>` brings the fault back,
  to test this. Where a road or a yard is laid on the ground, the ground wears the same
  picture: its own triangles stand a few centimetres above a road's in places, and the web
  hides them with a depth offset that geometry cannot carry.
- **Layers that choose by distance** (the surrounding city, the railway, the horse cars'
  rails) are read with the eye stood beside each part in turn, by the web's own update: what
  is kept is what the web draws to a visitor there. Its far stand-ins are never read. The walk
  goes in steps, so each piece it did not meet then has the eye stood in its middle and at its
  four sides. Only a piece that the web does not draw even then may be left out, and
  `notes.readBeside` names it, with its triangles, where the eye stood and what was drawn there
  in its place. Exports made before this lost the ties, weeds and rails of whole stretches of track and
  the stones along the lake (1904: 35 stretches of 57), and called them undrawn. `--fixture steps` adds
  short pieces between two steps, and `--sabotage steps` brings the fault back; the contract test
  uses both. A piece of any other layer that was hidden when read is looked at from beside as well
  (`notes.hidden`), and one that is drawn then stops the export. Ties are drawn to 650 m and weeds to 240 m,
  as in the web. The lake's stones are drawn to 330 m on purpose: the web stops at 110 m, where a stone
  is still four pixels wide. What that costs is not yet timed. What the city deals freshly round the walker himself
  (close goods, sign close-ups, neighbours' fronts) is left out and named, and so is what the
  clock moves.
- **What the page holds only near its visitor.** Some layers fill a small pool of meshes with
  whatever stands nearest: a page opened in one place never holds the rest. Whole years were
  first exported from one place, and 1871 lost 88,644 of its trees, their boxes, most of its
  street furniture and its parked vehicles without a word. These are now read from the year's
  own files, and the export stops if a record is never met: the trees of the outer streets and
  yards and the boxes round trunks (`data/street_trees`; the visitor is stood at each), lamps,
  poles, hydrants, posts and goods (`data/street_furniture`), and parked vehicles. A box is gone
  at 90 m, a tree has its two shapes. The web's flat picture of a far tree is not carried.
  Trees and lamps on ground that burnt on Saturday 7 October 1871 are as the web has them.
  `dealt_round_visitor.mjs <year> <e,n> <e,n>` moves the visitor and lists every mesh whose
  contents change: run it on a year before its first export, and after the web gains a layer.
- **`tile_sources.py <export> --source <chicago/4d>`** counts, for each kind of record, how many the
  year's files hold and how many stand in the tiles at the place the file gives, and names the
  reason for each that does not. It reads neither the page nor the exporter's own counts, and
  fails on a difference with no reason. Run it on each whole export. It also adds up the
  triangles that lie in the files, layer by layer, and holds them against the count below
  (`--drawn <MANIFEST.json>` lends that count to an export that has none).
- **The ground is drawn once.** Under its measured ground the web keeps a coarse base with 15 m triangles, and cuts it away
  in the shader wherever it draws the measured ground. All of the measured ground is here, so none of that base is. Until
  28 December 2026 it was: the exporter left the base out when the page gave it as one mesh, and not when the page had cut it
  into a batch, as it does now. In all seven scenes a second ground stood with the first, and over it wherever the land falls away:
  up to 3.5 m apart on 1835's banks. At the lake of 1904 it hid 2,800 of 6,600 m² of the stone face in six tiles. Our read-back had not
  seen it, for it held the level against the highest ground in the export. The exporter now asks each tile on a 5 m grid, and
  stops if the ground stands at two heights anywhere; `notes.ground` keeps the count and how far it stands over the height
  field. `--sabotage base` brings the fault back.
- **Every layer carries the triangles the web draws.** `web_drawing.js` draws each mesh alone with
  three.js and reads three.js's own counter, not the exporter's. A layer must carry that many, or
  the difference has a name in `notes.triangles`: left out (a far stand-in, what is dealt round
  the walker, the ground's coarse base) or added (lanes cut to follow the ground, a triangle cut at
  a tile's edge). With no name, the export stops. Exports made before this lost five of the six
  sides of 1871's railway timbers, whose box has one material and six groups, and no count of
  pieces showed it. A mesh that is packed again round the eye is counted as it was read, so the
  records still have to say that nothing is missing. `--fixture boxes` adds a layer of plain
  boxes, and `--sabotage sides` brings the fault back; the contract test uses both.
- **A picture's positions lie near nought.** The web lays many pictures by metres across the whole
  town, up to 4,374 repeats out, and Unreal keeps 16 bits of a position: it lost a quarter of a repeat
  there, and verges, planks and track beds became stripes. `texture_positions.js` moves each
  group of triangles by a whole number of repeats of every picture on it, along the axes that repeat, so nothing
  looks different and nothing is stored twice as large. A triangle that still lies farther out than 32 repeats
  and its own length stops the export, and `tile_sources.py` looks again in the files. The second set of
  positions is left alone. `--fixture walk` and `--sabotage positions` test it.
- **Of a near and a far shape, the near one is carried.** The eye above 1871's town stood too high to be
  shown the finer coal heaps, and the record called them undrawn. Where the web gives a piece shapes by
  distance (three's `LOD`), the nearest is taken. A piece the high eye never meets is looked for once more
  from a walker's height, and one that only the walker sees stops the export. `--fixture levels` tests it.
- **A garden piece of 1933 stands once, close.** The web changes a pot, a bed and a climber within 18 m and a flower
  within 6 m. The export stands beside each and carries the close shape alone; the count asks for exactly one a place.
- **A flower's colour reaches its petals, a driving car's paint its body.** The web's shader has a mask for it and an
  importer has none, so 1933 cuts such a shape by the mask (`cutByMask`): the rest stands uncoloured, each other cut
  (`...:tinted_970`) beside it in the piece's colour, mixed as the shader mixes it. The count holds both to the web's own.
- **A base colour is written as sRGB.** glTF defines it so, and Unreal decodes it so. The web keeps some
  colour pictures as linear light; they were written as they lay and came out too dark in Unreal. They
  are encoded now, and `notes.linearColours` names the materials.
- **"Ready" is not enough.** The page asks for a building's model twice, a quarter of a second apart, and then
  goes on without the building and calls itself ready. The exporter asks the page for every model and every
  picture that did not arrive, opens it again if there is one (three times at most) and says what it
  opened it for. A model that is not in the source tree at all stops it at once: Git leaves out Glessner
  House's large ones, and a new worktree needs `tools/recover_glessner_v4.py --materialize` first. After the settling time it waits until no file is still on its way, two minutes at most, and a file that
  never came stops the export. `--sabotage model` loses a model once and `--sabotage model-gone` for good.
- **A named building stands only if the web draws it** at the scene's day and hour. The register
  also holds what is gone by then: 1871's Lull & Holmes planing mill burnt the night before. The triangles of
  each building's model are held against the web's as well. Where the web leaves part of a model
  out, the building is carried from the web's drawing (`from_the_webs_drawing`): the forts' gates,
  which another layer hangs, shut; the four open passages of the first fort's covered way; the parade's
  slab of earth, laid as ground. The covered way can be walked no worse than in the web, which holds its
  visitor out of each of the four runs: here he goes up from the bank to the terrace, and going down is
  stopped by the cross-beam of the next gateway. A house door that a visitor can open stands shut, as he finds it, and
  does not open here (`doors_shut_that_open_in_the_web`: 70 buildings in 1904). A difference with
  no reason stops the export. `notes.namedBuildings` has the lists.
- **The beds of the town's kitchen gardens** (1812, 1835) lie on the yards' ground. The web draws them after it and
  nearer by a depth offset. Here that ground is raised by 4 cm, which hid the flat beds, so each bed is cut
  along the ground's triangles and lies at least 2 mm over it.
- **What Saturday's fire left** in 1871 (`still_layers.js`) is built by the web's own plan with the eye stood there: heaps,
  broken walls, chimneys, charred timber, coal and lumber burnt low. The burnt streets, walks and lots get a picture
  from above, as the ground does (`burnt_<tile>_baked_from_above`), because the web chars them in
  their shader. The working yards there are not charred on the web and wear their photograph, like all others.
  Smoke, flame, sparks and the glow in the coal are not carried. The web draws no street name on the 8 lamps whose glass the
  fire broke; they are named in `unsupported`, and any other name that is missing stops the export.
- **Roads that overlap** (1904's crossings) lie within a millimetre of each other, and the web
  draws the higher-ranked one last. Here each is raised 5 mm for each level it has. 1871's setts,
  wood block, walks, working grounds and lanes are raised a few millimetres in the web's order too
  (`LAID` in `tile_capture.js`), and the lanes over a working ground are cut to follow it. `tile_sources.py` counts the points where two pavings still lie
  within a millimetre, and fails above 1 in 10,000 (two slopes that cross always share a line). The worn fade the web lays where two pavings meet is not carried.
- **Shapes that only the shader opens.** The page keeps the cornice of a stand-in house (1904's 2,202) folded into
  the wall head, and the vertex shader steps it out by each house's height. Triangle counts agree for a folded shape and
  an engine draws nothing of it. The exporter runs that shader and files each cornice and roof under its tile; the walls
  stay one shared, solid shape. An export with a shape more
  than half folded is refused, `tile_sources.py` counts them again, and `--fixture houses` tests both.
- **The painted fronts of those houses.** The web draws their windows, doors and storeys in the shader. The material of the
  shared walls is named `context_facade_...`; its first texture coordinates are the corner's place along and up the unsized
  wall, its second say whether the wall faces x and whether it is a wall at all. Each placement carries, after its tint, the web's
  own `aStyle` (kind, frame and flat top, seed, width of a lot; nothing is painted above kind 4.5) and the house's width, height
  and depth in metres, all unrounded. `tile_sources.py` counts them and `verify_tiles.py` reads them back from the level.
  The surface that draws from them belongs to `tile_materials.py`.
- **What lies at the foot of a plant is not carried**: bare earth, roots and fallen leaves, which the web draws round the 64 nearest plants
  within 15 m of the eye, wholly in a shader (`plant-ground.js`). It shows most as a brown ring under the trees of 1871's parks and 1904's
  verges. The manifest names it, among the layers' left-out pieces and among the shader patches.
- **Pictures keep every colour.** A browser's canvas multiplies a colour by its alpha and loses it where that is near nought. The pavings
  of 1893 keep their dust in alpha and are not see-through, and came out with black, red and yellow specks. A picture that a canvas would
  change is written by the exporter itself (`exactPng`); all others keep the bytes they had.
- **Cut-out pictures with smaller copies of their own** (garden leaves, thickets, tree leaves). In the web's hand-made mips a colour does not fade into the
  black of what is cut away, and only the whole picture is exported. So there each pixel with alpha 0 takes the colour of the finest mip that shows
  something at that place (`texture_positions.js`, `colourUnderCut`); no other pixel changes. Without it garden leaves came out 12% too dark at mip 6 and thickets 17%.
  `notes.colourUnderCut` names the pictures.
- **The weeds by the rails.** 1904's tufts (`railway-tufts`, 202,160) are crossed cards whose normal points up on both faces, so the
  web lights them as it lights the ground they stand on, and it draws no shadow of them. Here they had worn the leaf surface,
  whose normal turns with the face that is seen: most of them stood nearly black. They have a surface of their own,
  `M_Year_Mask_Card`, that keeps the normal up, and cast no shadow.
- **Soft edges.** The web lets a strip on the ground run out over its last corners, by their opacity:
  the cinders, verges, beds and made ground of a railway, so 1871 (367,048 triangles) and 1904 (208,472). Those triangles get a material of their own,
  `<name>_softedge_<digest>`, with `soft_edges` in the manifest and the opacity in the fourth
  number of the corner's colour; the middle of the strip stays solid. `notes.softEdges` counts
  them, `tile_sources.py` fails when a file has fewer, and `--fixture edges` tests it. Where the fourth number says something else
  (a fair's kind of surface, the light above 1 of 1871's shop fronts) no face is taken for a soft edge (`runsOut`).
- **Ground the web cuts away**, for a layer that draws its own surface, is a hole here too. The
  test of a picture leaves those points out (`cut_by_the_web`) and holds the rest to 90%.
- **The house lots of 1871** (fences, sheds, yards, gardens) are also dealt round the visitor,
  but from one record of the whole city: `lots-1871.js` is asked for all of it at once, in the
  shapes it draws within 75 m, and what is placed is gone where the web stops drawing it
  (380 m; flowers and weeds 130 m). They stop nobody, as in the web. The worn paths behind the
  business blocks are drawn wholly in a shader and are not carried.
- **`unsupported`** lists what the web draws and this does not carry: shader patches, hidden
  and stand-in meshes, lines, and the layers left out. An export is refused when the page
  draws a layer that is neither carried nor on that list.
- **Colours above 1.** The web lays some corner colours on brighter than 1, and a glTF's end there: blossom and bark (to 3.1), garden leaves (to 2.6), the
  pale paint of both fairs (to 1.56). Such faces go to a surface of their own, the same but for how many times its corner colour counts
  (1.25, 2 or 4: `corner_times` in the manifest, `CornerTimes` in Unreal); the other faces of the shape keep theirs, so a dark colour
  loses nothing of its 8 bits. Up to 1.05 is let go: most trunks have no more. What it shows is the blossom of front-yard shrubs (cut to half
  its light in 1904), hedge shoots and potted flowers in 1933, garden leaves in 1812. `notes.coloursAbove` counts the corners by surface over the whole town that was read, and
  `notes.coloursClamped` what even 4 does not hold (nothing in the exports made so far). 1871's shop fronts have a way of their own (`over`).
- **Roofs wound inside out.** 1933 winds the slopes of one hipped roof (east 2125, north -4030) downwards on a one-sided surface. So the web
  draws not the near slope but the underside of the far one, which its even light from below makes look like a roof; Unreal had it black.
  A one-sided face that looks down with nothing above it is laid on once more, turned (`tile_capture.js` `insideOut`), without naming any
  piece: a body that is closed above has no such face and stays one-sided. `notes.insideOut` counts them: 3,812 faces (2,582 m2) in six
  tiles of 1933, 294 (76 m2) in nine of 1904, 61 (62 m2) in nine of 1893's downtown, none in four of 1812 and two of 1835.
  In nine tiles of the 1893 fair 719 (851 m2) are counted but left: their corners also say which way a face looks. 1871 was not counted.
- **Pieces drawn out where they stand.** One gable of 1 by 1 by 1 m is set down as every roof, 13 by 3 by 15 m say. Unreal turns its normals
  and leaves the stretch out, where three.js divides by it, so a low roof was lit as a steep one: the side away from the sun was black.
  1933's surfaces that know a piece's own sides set it right (`web_fair33.STRETCHED`). Of the others, the export marks those worn by a shape
  whose normals would lie 10 degrees off or more (`stretched`: 1904's gable roofs), and they wear `M_Year_Stretched`. Trees (mostly 2 to 6 degrees) and
  1871's houses (up to 7 on the whole of one, 20 on a slope) are left. The photographs, patches and masks of the other years do not look at the mark.

## The fair scenes

`1893_downtown`, `1933` and `1893` are drawn almost wholly as one layer, `context`. `tile_capture_fairs.js`
reads it and `tile_sources_fairs.py` counts it; the older years take only the opening of folded shapes from them.

- **People and animals are left out**, by the names and shapes the web gives them. A mesh that looks like a
  crowd and is not known stops the export. `notes.fair.people` counts what was left out.
- **What moves stands still** where the page held it, on its own route: wheels, cars, boats, flags.
  `notes.fair.moving` has the places. The flags of 1933 lie folded on their staffs in the page and only the web's shader
  opens them, so the exporter runs that shader once a corner, in the day's wind with its clocks at 0
  (`notes.fair.opened`). The surf along that year's shore drifts with the clock and is held where it starts. The 5,005 plain houses of 1933's South Side have their cornices folded in the same way, and the web
  opens each by the house's own height: they are written out one by one, with the numbers their painted walls are drawn from.
  Off the walls those numbers are what the web paints by there: how far down a cornice a corner lies (`TEXCOORD_0.y`, 0 at the
  lip), and on a roof the metres from its middle and half its size (`TEXCOORD_0` and `TEXCOORD_1`).
  The third and fourth texture coordinates of those houses hold the seed and the unit (the width of one row house in metres, 0
  where there is none) that the web places doors and blinds by: with `s = floor(seed * 2^24)`, `TEXCOORD_2` is
  `(s >> 16) + 1, (s >> 8) & 255` and `TEXCOORD_3` is `s & 255, unit`, because an engine may round a texture coordinate. An
  export from before has neither. `tile_sources.py` works both out again from each house's record. A mesh most of whose triangles have no area stops the export, and the count looks again: the
  numbers of triangles agree for a folded flag, and nothing shows.
- **1893 shows 8 July**, the day the web opens on, not the scene file's date (`--day`, with `--day-why`).
  The stamp keeps both.
- **1933 keeps the web's clock.** The scene file calls its hour local mean solar time; the stamp says so.
- **What is drawn only near the visitor** is taken from the web's whole lists, and each place is compared.
- **Every building is held to the web's own shape of it.** `fair_lists.mjs` runs the web's building code without a
  browser, and each corner it draws must be in the tiles within a centimetre. The streets are held the same way. Each
  building's record is then asked for its roof; where the web draws a part lower than the record says, the count names it.
- **The terrace behind the Grand Basin's wall** runs out into the lawn at the lawn's own height (1.718 m). It is raised 3 mm
  (`LEVEL` in `tile_capture.js`), or the two sheets are drawn in teeth.
- **Trodden ground** (`fair_street_worn_...`, 1893) ends in rags: the web leaves a place out by its dust and by how near the patch's rim it
  is. That number, `fairEdge`, travels as `TEXCOORD_1.x`, and `M_Year_FairStreetWorn` leaves out the same places
  (`web_paving.rim_code`). It casts no shadow (`tiles_bundle.lies_flat`): it lies 8 cm over the grass, as on the web.
- **What the web works out and writes in no record** (hedges in arcs, fences in bays, ramps, the quay's
  balustrades) comes from the web's own code too, and each piece is looked for at its place.
- **Surfaces the web makes in a shader** are carried by name with their numbers (`notes.fair.recipes`), for
  `tile_materials.py` to draw. Where the kind of a surface stands in the corner's opacity (`COLOR_0.a`), it is
  a code and never a soft edge.

## Fewer triangles in the level than in the export

Unreal drops a triangle with two corners at one place. In the ground they are all in the
water, almost always that of `outer`, where the web folds its rings flat at the water's edge: 10,516 in 1893's downtown, compared mesh by mesh
with the level. In the files of 1812 and 1835 there are 10,732, in 1871 12,832, in 1904 10,120 and in 1933 11,346, and each equals
what that level lacks. 1933 also has 1,482 in merged meshes and 8,640 in
placed pieces, slivers of trucks, hedges and rides; 1893 has 10,348 in its water and 3,201 in merged meshes.

That the level lacks as many as the export holds does not say that nothing is missing. In the first import of 1933 the numbers agreed
too, and 50,040 of those triangles were its flags and 80,080 the cornices of the South Side, which only the web's shader opens.

## Stamps

There is one scheme, the scene bundle's ([SCENE-BUNDLE.md](SCENE-BUNDLE.md)): a file is
`{path, bytes, sha256}`, and a set of files is named by the sha256 of its sorted
`sha256  path` lines (`payload_digest`).

- `inputs` is every file the page read; `absent` every file it asked for and did not find.
  If none changed, and neither did the exporter or its options, an export writes nothing and
  does not open a browser.
- A tile's stamp covers its own ground samples, its files, the prototypes and materials it
  uses and the masters it places. It holds no commit and no clock. `changed_in` is the
  commit of the export in which the stamp last moved.
- Otherwise the town is read again and only files that differ are written.

What would make two readings differ is asked for by rule: the frame loop is held, every
chunk is read and never a far merge, plants are asked for their detail levels one by one,
vessels stand at their berth on an even keel, the river's ripple is read where it starts, and
canvas textures are drawn in software.

The GPU still rounds. Three exports of an unchanged 1835 differed in some 40 of its 326 ground
pictures, by 1 in 255 at most and nowhere else; the
most pixels seen in one picture were 11,352 of 1,048,576, in 1904. Within
one page the same picture comes back bit for bit, in another order or 20 s later; it is one
page load and the next that differ, and the cause is not known. So a
fresh picture that is nowhere more than 1 in 255 from the stored one, in the same shape, is
that picture: the stored file stays. The receipt counts them (`pictures_kept_but_for_rounding`,
`most_pixels_off_by_one`). Everything that is not a baked picture must match byte for byte.

## The import

`run_tiles.py` holds to the update contract:

1. The export is verified whole first. A missing, short or changed file refuses it.
2. The same export twice starts no editor and writes no file.
3. A unit (a material, prototype, master, tile, or the year's light and spawn) is imported
   when its stamp changed, also under a name it had before.
   How far off a shape is drawn, its shadow and whether it stops a walker are set where it
   stands, so a change of these brings in every tile that holds it.
4. Only files the ledger lists as the importer's are replaced or removed. Anything else in
   the year's folders is kept and checked to be byte for byte the same.
5. The import runs in a staging copy. The project's level is swapped for it only when every
   unit is there and counted. A failure or a kill leaves the project as it was, and
   `--rollback` brings back the import before.

A second editor run (`tile_materials.py`) then hangs the new material instances from
surfaces that read vertex colour and each instance's tint, which Interchange's own do not.
They are a unit like any other, in the year's folder. `--no-surfaces` leaves them out.

One import of a project runs at a time; a second is refused.

It never sets a property on an asset of the engine and never saves "all dirty packages":
both reach every project on the machine. `run_tiles.py` hashes the engine's Interchange
pipelines before and after an import and refuses the import if one changed.

What a walker stands on collides with its own drawn triangles, from both sides. That makes a
street wound face down solid, but the engine's walker slides over it and never lands. So
`tile_floors.py` turns such floors up in a copy before the editor starts, by the same rule as
the committed-only import (`Scripts/ground_contact.py` `floors_up`: only under a material that
draws both sides). 1835 has 138,679 such faces in its streets and 99,044 in its masters.

The light is stamped apart: a change of light brings in the unit `frame/year` alone. Nanite
stays off: its fallback mesh had kept 251 of 1.3 million ground triangles for collision.

Every triangle of a master is solid, except its plants: grass blades, wall vines and glasshouse
leaves are taken out of collision by the slices' own rule (`slice_rules.is_soft`,
`import_masters.let_through`), because a walker stuck in the Glessner House's 20,000 blades of grass at
120 frames a second. `verify_tiles.py` reads that back (`soft_plants`).

The import runs without mesh distance fields (`r.GenerateMeshDistanceFields=False`, for that
run only): building them took most of its time and could hang the editor when a material
changed under a build. They are derived data in the engine's own cache. The last step makes them once the
import stands (`tile_shapes.py`, `shapes` in the summary, with its seconds): otherwise the first start
from the editor binary makes them in the background, and until then the light is another one. It
works on a copy it throws away, since an editor adds settings to a project it opens, and if it fails the import stays. A cook makes its own. `measure_year.py --fields`
lists which meshes have one, and `--fields-off` is its control.

In the level, a tile's meshes are one actor each and its placements are instanced components
of one actor, tagged `ChicagoTiles`, `year:`, `unit:` and the layer; a building carries
`structure:<id>`, its grade, and `review_required` where the record does. (`touches_removal` is a household's flag, and no household is carried.)
Streaming cells are the tiles (200 m, loaded within 1,200 m; `--loading-range`), also in a level
that was there before. `verify_tiles.py` reads a level back and holds it against the
export, which `tile_sources.py` has held against the records and the web's own triangles; `measure_year.py` takes frame time and memory;
`year_stills.py` draws a year from the eyes the web's own stills were taken from. Assets are
under `/Game/WebSlice/<year>`, so `materials.py` finds them as it finds a slice's.

What stands beyond the loaded tiles is their far form (`tile_far.py`, then the engine's own HLOD builder, the last step of an
import): the same meshes at their coarsest shape, standing while the tile itself is away. The ground and the water always do, the
buildings and trees up to 4 km from the eye. Fences, beds, rails and pieces under 4 m are left out. Two layers, because all of
1871's 41,837 meshes at once stopped the engine on Metal. The engine passes over a piece that could move, without a word, so
`import_tiles.py` fixes every piece in its place and `tile_far.py` refuses one that is not. From the rim of the web's own ground
and water, whose end its haze hides, a level sheet in the rim's colour runs on to the horizon (`toHorizon` in `texture_positions.js`).

Its ground points are held against the ground the web draws. The web's height function is reported beside that and is
not the same: on a bank the drawn ground is coarser, and outside the measured ground, where 124 of the 1,625 points of
1812 and of 1835 lie, it answers 0 while the drawn bed of the lake goes on.

On 1835's Dearborn Street drawbridge a walker stands 0.95 m higher than on the web, on purpose. The model's deck lies at
3.11 m, and the web's walking height there is 2.16 m, below the boards it draws; Unreal walks on the boards.

One difference a read-back shows is not a fault: the level holds fewer triangles than the export, because Unreal
drops those without area. Some 10,000 to 13,000 of them are the far water of `outer`: the web draws it as rings round
the eye, and where a ring leaves the water's rectangle it folds flat. The others are the web's own too: 30,585 in the
streets of 1835 and 72 in the fort gates of 1812.

**A year keeps its ground plants, or says so.** They are packed for one version of the web's code. An export after a change on the web
cannot take the old packing: it is written, names the reason and ends with exit 3. Pack them again (`--plants 5`), or say
`--drop-plants`. The import refuses an export without plants when the level has them, unless it is told `--drop-plants` too.
On 28 December 2026 both had let 1835 lose its plants without a failure.

**What is kept is not touched.** The steps of an import write some shared files again, such as the pictures of the boards, though the
unit they belong to is kept. The same picture then had other bytes than the ledger names, and `build_year_app.py` refused the
year. A kept unit now gets its own files back before the swap (`kept_files_put_back`).

## The people

```
node life_export.mjs --year 1835 --out <export>             # browser, needs a GPU; half a minute
python3 life_bundle.py verify <export> --scene 1835 --source <chicago/4d>
python3 join_people.py --figures <export>/life/dresses --out <new dir>
python3 test_life_contract.py --export <export> --source <chicago/4d> --ground <tiles export> --work <empty dir>
/usr/bin/python3 life_ground.py --export <export> --ground <tiles export> --source <chicago/4d>      # who stands with a shoe over an edge?
```

Who is out of doors within 250 m of the year's walking route (`routes/`), at the scene's hour. The files lie beside a
finished export, or in a folder of their own; the town is not read again. So far only 1835 has been exported.

| file | holds |
|---|---|
| `LIFE.json` | the stamp: the web's files it was made from, the exporter, the hash of every file below; written last |
| `life/people.json` | one record for each person |
| `life/dresses/figure_<dress>.glb` | each dress once, with the movements `stand`, `talk` and `walk` |
| `life/dresses/figure_<dress>.lod2.glb`, `.lod3.glb` | the same dress at the web's two farther levels of detail, in the same pose, without pictures |

- **Nobody is placed here, but some are set aside.** The list is the page's own day (`human-days.js`); where each one stands, and a walker's
  round, are read off a second crowd made with the page's own `crowd.js`, with its clock in our hands. Whole figures the
  page has already built are put on that list, since it leaves them out. No file of the web is changed.
- **Room for everybody.** The day may set two people on one spot, or a worker in the middle of a ring of talkers. The web hides that near a visitor,
  where one works, steps up or goes aside; a list that is played back cannot. So whoever would stand nearer than 65 cm to another, or to the line
  a walker takes, is moved to the nearest free spot: a worker before a talker, at most 2 m, not through a wall, into water or off a step. `web_place` keeps where the
  web had them, `moved_for` says why (`room` or `floor`), and `apart` in `LIFE.json` counts them. `life_bundle.py` refuses people nearer than 60 cm.
- **A floor under both shoes.** The web stands a figure by one height, so a shoe may hang over the edge of a plank walk or stand in a dip, and on the web
  the walk has no thickness to show it. Whoever stands with the heel, middle or ball of a shoe more than 4.5 cm over or under what is drawn there is moved like the
  crowded, and every new spot has a floor under the whole stand. On a building's own steps the web's height for them counts. `life_ground.py` looks again, with the
  shoes of each dress as its movement has them and the tiles as they were exported: 5 cm is its limit. Walkers are not asked; their way is the web's.
- **Who is not in it**: whoever the page calls out of a door for the moment, to talk with a group or on the way home again.
  They are on no list, and another visit has others. In two visits these were six different people within reach of the route.
- **A person**: `id`, `dress`, `does` (stand, talk, walk, work) and `plays`, the movement to show for it; `place`
  [metres east, north, up], the feet on the ground; `heading_deg` clockwise from north; `looks`: their own height (a
  scale on the dress, as the web's whole figure has it; its shared bodies beyond about 28 m take another, up to a tenth
  off), age, sex and build, a tint for the skin, the colour and cut of the hair, `colours` by the web's material names
  (linear), `without` and `not_worn` for what they have put off. A cloth with a pattern has the pattern's
  mean in its colour, as the web's crowd has it, so near by it is a little off the web's figure. Dust and mud are left out.
- **A dress's own `colours`** in `LIFE.json` are what its file shows: the material's colour times the mean of its picture. So
  person / dress is the tint for a piece. Where a piece has a colour of a person's own the web takes its picture off and
  draws it plain; the dark bodice of `flynn_mary` (0.01) needs a tint of 20 or more, and is better painted plain too.
- **Height is that of the ground as the tiles draw it**, not the web's table. The web lays streets, yards and boards a few
  centimetres over the table and lets a foot sink; the tiles lay some of them 4 cm higher still (`DRAPE_LIFT_M`). So a foot is put
  on the top of what is drawn under it, up to 30 cm over the table. `LIFE.json` has under `ground` how many that raised.
- **A walker's `path`**: to and fro between `from` and `to`. `t` seconds after the start they are
  `x = (t + start_s) mod round_s` into the round: `length_m / speed_m_s` seconds from `from` to `to`, a rest of
  `rest_at_to_s`, the way back, a rest of `rest_at_from_s`. In the last `turn_s` of a rest they turn half round, to their
  `right` or `left`, by `u*u*(3-2u)`. `ground` is the height along the way, [metres from `from`, metres up], straight
  between its points. The movement is `walk` on the way and `stand` in the rests.
- **A dress** is the web's figure at detail level 1, worn by nobody: the body as drawn, with the hair most of its wearers
  have. It was led over level ground at the crowd's pace (1.25 m/s for everybody, as on the web), so `walk` needs no change
  of speed to go with the path; `stride_m`, `strides` and `seconds` say how long it is. A movement's last pose is its first:
  `walk` is two whole strides, `stand` and `talk` are 8 and 10 seconds whose first two are faded in from what came after the
  end. It moves on the spot and faces +z in the file.
- **The farther levels come from the page too.** The web cuts waistcoats, collars and sleeves in the browser, at every level; the `.lod2.glb` and `.lod3.glb` among its
  assets hold the cloth as it was before. A dress joined from those has a waistcoat that ends under the chest beyond 30 m. `test_join_people.py` measures the cloth over both
  shoulders at all three levels: at least 2 cm wide from front to back, with no shirt, braces or skin through it.
- **Work is not recorded**: those people have `plays: stand` and `work_not_recorded`. `carries` says what a haul has in hand.
  People on or with a wagon are in `left_out`.
- **Unchanged sources write nothing**, as for the tiles; `--check` says what is stale, and a forced second export is the
  same to the byte. Refused in plain words: a missing, cut
  short, changed or unlisted file, a record that lacks something or holds nonsense, people who stand in one another, people of another year or beside the
  town of another, other records than the town's (`run_tiles.py` compares them also when the people lie in a folder of their own), another kind of export, a source that has changed since.

## The people in the engine

```
python3 run_tiles.py --engine <UE> --project-dir <dir> --export <tiles export> --source <chicago/4d> [--life <life export>]
python3 build_year_app.py ...                                         # as for any year
python3 life_app.py hold  --app <app> --life <life export> --out <dir>         # everybody read back and compared
python3 life_app.py dyed  --app <app> --life <life export> --out <dir>         # everybody's own colours, found in pictures
python3 life_app.py rest  --app <app> --life <life export> --out <dir>         # a walker at rest: as sharp as with the clock held?
python3 life_app.py gone  --app <app> --views <views.json> --out <dir>         # is nobody drawn beyond chicago.People.GoneM?
python3 life_app.py levels --app <app> --life <life export> --out <dir>        # is everybody drawn in one level of detail, and not in two at once?
python3 life_app.py shots | film | cost ...                                    # pictures, a film, what they cost
node life_views.mjs --life <life export> --spots <spots.json> --out <dir>      # the web's side of a pair, and the eye and the moment for `shots`
python3 test_join_people.py --export <life export>
python3 test_life_import.py --engine <UE> --source <chicago/4d> --project <dir> --export <tiles export> --life <life export> --work <empty dir>
```

**One command brings them in, and the same one again.** `run_tiles.py` takes the people that lie in the tiles export, or in the folder
`--life` names. They are units of the ledger like the tiles: `life/surfaces`, `life/dresses/<dress>` for each dress, and
`life/year`, the actor that holds them with the packed list. A dress's stamp is what it is joined from, so after a new export only the dresses that
were cut anew are joined and imported, and the same export again starts no editor. A year without a life export has the stamps
it had before, and builds as it did. A run that brings no people is refused while the level has them, unless it says `--drop-life`.
`--drop-life` takes them out and does not look at people beside the tiles. So it also brings a town whose people are out of date; they have to be exported and brought again afterwards.
The dresses are joined before the editor starts, and one that cannot be joined (more than nine garments, or a movement missing) is refused then, before the town is imported.
The editor stops at random while it imports meshes with bones; it is started again, up to eight times, and goes on after the last finished dress.

**Whose garment a corner is** stands in the joined mesh's second picture coordinate (`join_people.py`): u = (number + 0.5) / 16, 0 for
what has no colour of anybody's own. Interchange drops vertex colours, so it is not one. It is there in all three levels, and the packaged
app reads it back from each.

**Everybody's own colours** are 33 numbers of their copy, in the order of `people_assets.py`: three that multiply the skin, three for the
hair, three for each of up to nine garments. Below nought the dress keeps its own. A garment with a colour is painted plain with it, as on the web.

**The packed list** is `Content/ChicagoData/Life/<year>/people.bin`; `life_year.py` has its form. One that is missing, cut short or changed is brought again by the same command. The 10 cm steps of the board walks are eased over
30 cm there, and stay within 3 cm of the exported ground.

**What lies under a garment is cut away** (`cut_under` in `join_people.py`). The pieces of a dress have weights of their own, so in a stride a frock came out through the pinafore
over it, 130 to 420 square centimetres at the worst, a knee or a hip through trousers, a shirt through their seat. Nobody can see a face with cloth over all its corners and all round them, so it goes;
along every edge of the outer piece a strip of 3 cm of the inner one stays and is pressed 5 to 10 mm under it, with its long faces split there first. Between the legs no cloth lies along the skin's
own normal, and at the farther levels the thighs stand out through the trousers: skin with half of all directions round it filled by one garment goes too. An apron or a pinafore hangs on the weights of the
cloth right under it. All ten dresses together have 4% fewer faces by it at the first level, 3% more at the second and 15% more at the third. `test_join_people.py` moves each dress and measures what still comes out,
and how much skin shows between knee and hip from twelve sides: 12 square centimetres in the worst picture is the limit of both, and `--uncut` shows that they fail without the cut. The first looks at cloth and skin
of the trunk and legs, not at arms, collars, hats or shoes, and from straight in front and behind only: from the side more is left of a pinafore ("Not the web's yet").
A pinafore can no longer be taken off somebody by hiding it: there is no frock behind it.

**In the app** (`ChicagoLife.cpp`) each dress has six components of its own, one for each level of detail with shadows and one without, outside every level that streams. Each draws its one level,
and the code puts everybody into the one for their distance. Until 2 January 2027 a dress had two, and the engine chose the level copy by copy: it asks no copy that is alone in its component, or alone in its square of 41 m there,
and draws it in every level whose distances that square touches, one over the other (`InstanceCullingContext.cpp`, `SingleInstanceProcessingMode`). So it was with at least half the people close up: one reading found 21 of 40, `life_app.py levels` all 35 it saw.
For the same reason a copy that is alone is not held to `chicago.People.GoneM`. Walkers follow the
formula above with the world's clock, `walk` runs at pace / (the dress's pace x their height), and every leg and rest starts its movement anew with a quarter of a second between
them. Who stands costs nothing once they stand; a walker is moved when they would have gone a third of a pixel. No ray is cast.
The engine keeps for each copy where it was one picture ago, and keeps it until it is told another: who has stopped is therefore sent once more, or they would be drawn smeared,
as if still walking, all through their rest.

| console variable | does |
|---|---|
| `chicago.People` | 0 takes the people away |
| `chicago.People.Clock` | seconds since everybody set off, held still; below 0 the clock runs |
| `chicago.People.ShadowM` | how near they cast shadows, 30 m |
| `chicago.People.Level1M`, `Level2M` | where the second and third level of detail begin, 30 and 60 m |
| `chicago.People.GoneM` | beyond it nobody is drawn, 600 m |

All of them can be changed while the app runs.

**Skin gets more of the sky.** The web lights skin with 2.1 times the sky's share (`human-skin.js`); without that a face was half as bright as the coat
under it. The skin surface adds what is missing from the level's own sky light, as light of its own.

**How it was held, on 2 January 2027** (the 18 tiles along Lake Street, 400 people, a packaged app without ground plants, M5 Max):

| | |
|---|---|
| place, at eight held clocks and while flying 830 m | at most 3.4 cm from `people.json`, 0.04 degrees |
| doubled or missing | nobody, in 2,486 pictures of the flight |
| nearest two who stand | over 0.6 m; 33 pairs were nearer before, counting who stood in a walker's way; 26 people were moved for it, and 29 for a floor, by at most 1.2 m |
| a floor under both shoes, by the export | all 271 who stand; 21 had a shoe over or under it before |
| the app's solid ground under their feet | 98.2% of 3,200 places within 5 cm; `hold` wants 97% |
| the waistcoat over the shoulder, at its narrowest | 5.1, 2.7 and 3.0 cm at the three levels; before, 2.1, 0 and 0 |
| what plays | the movement, and the moment in it within 3 ms, read back from the engine and not worked out again |
| drawn smeared at rest | 75 of 159,094 pictures of somebody at rest (68 to 208 in other runs): one each when somebody 70 m off or farther stops, told one picture late, under a third of a pixel |
| a resting walker close up | 0.88 as sharp as with the clock held; 0.72 before they were sent once more |
| a shoe that is down | at most 1.9 cm in a whole stride, 1.35 cm more than in the file |
| drawn in one level of detail | all 35 people seen of 38 tried close up; in the app before this, none of the same 35 |
| cloth torn open, seen from straight in front or behind, or skin between knee and hip from any side, walking or talking | at most 11.9 and 1.1 square centimetres in the worst picture; before, 417 and 75. A pinafore seen from the side: 27 |
| own colours, read off pictures without light | 35 of 36 people match their own best; the last stands behind a fence |
| cost along `lake_street`, with six components to a dress | 0.5 to 0.9 ms of graphics time in 14 at 3840x2160 and 0.06 to 0.17 ms of the game thread, by the middle picture of each run; four runs each way, in neighbouring pairs 0.60, 0.48, 0.86 and 0.83 ms. Other jobs ran on the Mac meanwhile: the four runs without people lay between 13.4 and 13.8 ms, and the slowest pictures say nothing. With two components, on 1 January, it was 0.7 to 1.1 ms on a quieter Mac. At 1600x900 the app keeps to 120 pictures a second, the chip idles and the cost does not show |

At some moment 14 of 400 are where the app's solid ground is not what is drawn under them, three who stand and eleven on a walker's way. `nelson_john_m` and `rc_sullivan_mary` (moved 20 cm for room) have
their middle over a gap between two boards, which bear both shoes. `milow_john` stands in a fence, as on the web, whose rail is 27 cm above his feet; the others walk, and pass an edge
or something solid that rises 46 to 59 cm.

**With the ground plants and the brown ground** of the same day's town no app was packaged. The same people, to the byte, were imported with a new export of the 18 tiles and 1,012,478 plants, and looked at
uncooked at the four places and at people in reeds, turf and yards: they stand on the same ground as before, among the tufts and cards, and nobody is doubled. Feet on turf or bare ground are to be seen in four of those pictures; reeds and a board fence hide them in others. What people cost beside the plants was not measured.

**To see a farther level close up** set `chicago.People.Level1M 0.1` and `chicago.People.Level2M` to 99999 for the second or 0.1 for the third. The engine's `r.ForceLOD` does not reach these components.

**Measure the cost where the chip is busy**: `life_app.py cost --res 3840x2160 --also ',r.ScreenPercentage 100'`. Compare runs next to each other, not
days apart. **Single slow pictures come with and without people**: the slowest of a run was 21 to 38 ms with them and 16 to 34 without here, and up to 118 ms with them in another reader's
runs. What makes them is not known.

**Not the web's yet**: everybody in a dress has its one face, build and cut of hair; `looks.build` and `looks.hair_cut` are in the export
and are not drawn. Cloth is plain: no weave, pattern, fold or braces as on the web's nearest figures. Work is shown as standing. What a haul
has in hand, and whoever is on or with a wagon, are not there. Nobody looks at the visitor or steps aside. `not_worn` is exported and not read: four girls wear a pinafore and five women in the
dress of `flynn_mary` an apron that they have put off on the web. The shoe of `child_boy` comes out through the back of his trouser leg in part of the stride, a few centimetres near by and a patch at the
farthest level, and so does the heel of `flynn_mary` through her frock at the farthest. In part of the stride the frock still shows by the side fold of a pinafore: from straight in front as specks of 1 to 3 cm,
from the side as a dark slit. In a picture of `rc_wilcox_martha_2` from 4.5 m it is some 15 cm long and 25 square centimetres; measured every 15 degrees round that dress it is at most 22, 27 and 8 at the three levels.
Of four other dresses measured so none has over 15. A patch of the collar shows on the neck of `peck_philip`. The working women's bodice and apron have a few dark specks of about 1 cm along the
apron's band, to be seen from about 2 m, and the band stands clear of the body at the back.
The web has the frock through the pinafore and the shirt through the seat of `settler` (a gash some 10 cm wide, at its levels 1, 2 and 3) as well; here they are mended.

**What the web's own places and ways do, and was left.** `milow_john` stands in a fence and `rc_abrams_john_wife` touches a woodpile. Eleven walkers pass through something solid in part of their
way: `fullerton_alexander`, `rc_fisk_anna_2` and `rc_murphy_thomas` a post of a shop front, `rc_crandall_benjamin`, `rc_forsyth_william_child_1` and `rc_woodruff_eliza_4` a fence,
`rc_bourassa_madeleine_4` and `rc_lyman_ruth_1` a woodpile, `rc_chapman_george_child_1` and `rc_ingersoll_chester_child_2` goods in a yard, `rc_kinzie_james_child_3` the corner of the Green Tree Tavern.
One pair of children walk through each other where their ways cross. `life_ground.py` and the room that is made for everybody look at who stands, not at ways.

**Do not look for the same people in the same places** in a pair of pictures. Walkers whom the web has made whole figures run on a clock of their own there. Who stands is moved
there too, near the visitor: along Lake Street, at 19 spots, 45 stood where the app has them, 23 elsewhere, most of them a step forward, and 21 were on the web only.

**Two things come from the web's own formula and were left**: about 34 to 41 s after the start nearly all walkers are in step, and a walker turns half round on the spot at the end of a rest.

**Not shown: shadows.** 1835 is overcast and no sun comes through, so no picture here has a person's shadow in it. Look at a sunny year before relying on `chicago.People.ShadowM`.

## A year as a Mac app

`build_year_app.py` packages an imported year with the native walker: `--tiles-project` is the project `run_tiles.py` wrote, `--year`
the scene. All seven scenes go this way (1812, 1835, 1871, 1893, 1893_downtown, 1904, 1933). It copies the native project and the
year's content, checks every file against the importer's ledger, cooks, zips and walks. Its receipt holds the commit, the size
of the app and of the zip with its checksum, frame times and memory. A year needs a route of 800 m or more in
`routes/<name>.year-<year>.txt`, across tile edges. A receipt is not leave to publish: each app needs the owner's word.

**A line that is not in the app.** Stills made in the import project (`year_stills.py`) show a thin dark line along the edge of 1835's
track by the river, where the track lies 5 to 6 cm over the ground. The packaged app does not draw it from the same place. Which
setting of the import project does is not known.

**A crash in the engine, and two settings against it.** On 28 December 2026 the 1871 app stopped in play with `Assertion failed:
UploadDataProxy == nullptr`. It is a race in Unreal 5.8.2: the last frame's render graph is taken down on a worker thread, where
the engine waits on task handles that the render thread is replacing for the new frame, and writes into a task that is already
freed. The new frame's culling data stands in that memory. By itself it is rare (once in our walks, none in ten passes over the
same place, twice). Held to that order of threads in a debugger it happens at the first try, and `r.SceneCulling.Async.Update=0`
does not stop it. `r.RDG.ParallelDestruction=0` with `r.RDG.ParallelExecute=1` does: 601 of 601 frames were taken down on a worker
before, 600 of 600 on the render thread after. Both are in `Config/DefaultEngine.ini`, and `walk_slice_app.py` fails an app that
starts without them. The engine's users have reported the same crash, and that 5.9.0 still has it:
<https://forums.unrealengine.com/t/2857163>. Look again when the engine is updated.

## Light and weather

The sun stands where the scene's own hour puts it (`tile_frame.py`, `slice_rules.daylight`). The
sky is the one the web shows on that day (`weather.js`: a dated record, or else that month's
climate), carried as `scene.shown.weather`: 1812 and 1871 fair, 1904 broken cloud, 1835 overcast.
An export without it gets a fair sky. The import then warns, and its `daylight` says `sky_from: nothing`.

Skylight is 1.3 times the engine's own, for every year and every height of the sun. On a grey plate
in the open, shade gets 19% of the light on level ground in 1812 (sun at 43 degrees), 24% in 1904
(63 degrees) and 34% in 1871 (15 degrees). NBS Building Science Series 152 calls a sky clear up to
about 20%. Under an overcast no sun comes through, and the camera stays as it is on a clear day: the web
holds one exposure in all weathers, so a dull day looks dull.

**The exposure of a year is fixed, as the web's is** (`web_light.py`). Until 28 December 2026 the camera adapted over two stops and
opened up wherever half a view lay in shade, so sunlit ground turned pale. Now it follows from the sun's height and a grey card: the light on
Unreal's level ground over the light an 18% card sends back under the web's sun, and three stops less, the distance at which four views
of 1933 agree with the web's. The cards were measured in the web's page 60 m over each year's start. When the web changes its sun or its exposure, the import stops until they are measured again.

| year | sun | the web's card (white = 1) | EV100 | |
|---|---|---|---|---|
| 1933 | 54.7 | 0.692 | 15.42 | seen in four stills |
| 1812 | 43.2 | 0.581 | 15.39 | seen in two stills, at 15.42 |
| 1893, both scenes | 62.2 | 0.758 | 15.42 | calculated |
| 1904 | 62.9 | 0.763 | 15.42 | calculated |
| 1835 | 70.5 | about 0.81: its own card lay under the closed sky | 15.43 | calculated |
| 1871 | 15.4 | 0.466 | 14.02 | calculated; to be held against a card in Unreal before it is packaged |

Brightness of the six views, darkest tenth / middle / brightest tenth (0 to 255; the leaves' new share included):

| view | web | adapting | fixed |
|---|---|---|---|
| 1933, hall | 19/47/88 | 60/103/181 | 22/46/93 |
| 1933, church | 23/81/184 | 34/118/195 | 21/79/149 |
| 1933, hospital | 22/39/99 | 25/77/185 | 18/36/97 |
| 1933, porches | 23/58/148 | 28/103/215 | 8/49/132 |
| 1812, under trees | 21/52/132 | 44/101/212 | 14/46/120 |
| 1812, open prairie | 58/73/112 | 90/119/151 | 68/92/116 |

What is left: places under a roof are darker than the web's, whose light from the sky no roof holds back. The engine's own remedy,
Skylight Leaking, was measured on a grey card on a porch and left out: the card asks for a share of 0.05 to 0.3, at which the darkest tenth of
that view rises from 11 to 12 to 18 against the web's 23, and 0.4, where the card is too light already, gives 19. White clouds are duller than the web's
(149 against 184). Shade is bluish here and brownish in the web's 1933: an 18% card by the church 21/23/28 against 16/11/10; the stone's own colour is the same.

The camera keeps the engine's white (6500 K). A neutral grey plate in the sun has red over blue of 1.19 in 1812, 1.14 in 1904 and 1.61 in 1871; in shade 0.39, 0.60 and 0.63.
A street that looks yellower than the web's has that colour itself (downtown's: 1.99 before any light), and the web's light is bluer.

The sky light catches the sky once, when the level opens. Refreshed all the time, as before, it drew the
clouds into its picture every 16th frame, and those frames took about 16 ms longer (1904, M5 Max,
1920x1080). Whatever changes the hour, the weather or the clouds in a running level must call Recapture
Sky on `SkyLight` (`USkyLightComponent::RecaptureSky`, also a Blueprint node); nothing does so yet.

**A sky with clouds is drawn once, at the import** (`tile_sky.py`), into a cube picture on a dome, as the web marches its
clouds once into a picture (`sky-clouds.js`). Marched in every frame, 1835's took 11.2 ms of 20.9, and 2.3 more for the
shadow of the deck on the ground (M5 Max, 1920x1080, standing on Lake Street). The sky light takes a second, smaller picture
without the sun. Under a deck that hides the sun, the sun lights the air and nothing that stands in the year. The step
draws off screen, so that import needs a graphics chip, and it is part of `frame/year`: another hour, day or
weather in the export catches another sky. `sky_picture.py` refuses a black one. A level whose hour changes while it runs would need
its own step: the live clouds are still in it, switched off (`Year_Clouds`). Which skies are caught says `caught` in `slice_rules.SKIES`:
all but a clear one, which no year has. The live clouds of a broken sky took 19 of 30 ms by 1904's lake (editor binary, 1920x1080).
**The clouds stand still, where the web's drift slowly with the wind**, and they do not shift against each other for one who flies.
The picture cannot hold the light of the sun's disc, so unless the sky is closed the dome adds the engine's own where the picture
has the sun in clear air.

Not measured, or not checked:

- The cover and density of each kind of cloud are set by eye against the web.
  A `clear` sky was never drawn.
- What a leaf keeps and passes on, and what reeds and grass hand to their inside, is tuned at four views.

Light comes through leaves, reeds and grass (`slice_rules.is_leaf`), yellower where the leaf is
green; a petal passes on its own colour. Under a closed sky the inside of a stand of reeds
gets six times the share it gets on a clear day. That stands for something the web does and the sky does
not: it sends its full sun through every blade in all weathers, which is half of all the light on
1835's reeds. Its cattail heads are orange for the same reason; here they have the same colour and less
light, and look dark brown. Seed heads and stalks have no gloss, as in the web.

**The inside of a crown gets the web's own share of the sky.** The web adds 0.22 of a leaf's colour as light from the sky, however deep the
leaf sits (`LEAF_SKY_DAY` in `time-of-day.js`). `web_leaves.sky_share` reads that number and turns it into a share of Unreal's day round the crown:
0.60, for near and far trees and under every sky, where it was 0.06 near and 0.10 far on a clear day. The conversion rests on estimated means. Reeds and grass keep theirs.

Trees differ from reeds and grass, as in the web's `leaf-light.js`: what their leaves hand on of the sky's light keeps
the leaf's own hue. A near tree or bush of 1812 and 1835 has bark and leaves on one sheet (`tree-surface.js`), and light
passes only through the leaves. Taken for wood altogether, 1835's willow was black.

The web packs two shapes of leaf into the picture coordinate of a grown tree: from 170 m two-sided tufts (`U` from 2), and
within 14 m single blades (`U` under -0.5). `M_Year_Leaves_Crown` unpacks both with the text of the web's `leaf-soft.js`
(`web_leaves.py`, which stops when that file is written otherwise). Read as plain coordinates, the far trees of 1812, 1835 and
a few of 1904 stood bare in play; stills did not show it, because they drew the finest level at every distance, and no longer do.
Not carried: a blade's own number (its holes, lean and teeth vary with it), its raised veins and its thinner tissue, and the
web's `foliageMipmaps`, which keep each kind of leaf as dense in a small picture as in a large one.

The ground plants of 1812 and 1835 (T-4699) wear a surface of their own, `M_Year_Sward`, made with their holder by
`import_plants.py`. It has flora.js's two lights: what a matt blade sends back, and `chiExtra`, the light through and round a
thin blade, which on the web is several times the first and makes a sunlit prairie bright. How much of it a corner sends
on is the root of its share of `GLOW_MOST` in the corner's alpha (`flora_corridor.js`, `glows`). The web gives this light no
shade, under a tree or a cloud, and neither does Unreal. A card, which stands for many blades, has 0.3 of it, as there. The web's
grass is a Lambert surface that its sky never reaches, so this one takes no light from the sky either, only the little that
flora.js hands on between blades. Long blades roll from edge to edge, and the stems of a tuft's sheet each turn to the side as far
as the blue of the web's stem picture says (carried as a normal picture). A sheet is cut out at the web's own share of its
alpha, 0.46 for a tuft near by and less once a blade is a pixel wide. Left out is the brighter rim of a wild petal. An export
from before says nothing of this light (no `plants.glow_most`), and its plants keep the year's leaves. Measured on 1812's
prairie, same eye, web then Unreal (1 January 2027): lightness near 85 and 87, in the middle 86 and 93, the darkest twentieth 42
and 39, hue 85 and 79 degrees, saturation 0.82 and 0.71. 1835 is not measured with it yet.
Still different, both measured on 1 January 2027 and not mended yet. The grass is paler and greyer than the web's, and the blades are not
the reason: their own colour is close to the web's. On a computer with full detail the web shows its picture through three's neutral
tone curve (`street-realism.js`, since 27 December 2026), which takes the same small amount from red, green and blue and so deepens every
green; Unreal shows its film curve. And open sand between the tufts is green where the web's is brown: the ground's picture is taken from
40 m up, and from 31 m on the web lays its far prairie's green over the ground, so near the visitor the picture is the far one (1812's
sand, red to green: 1.01 without that layer, 0.80 with it, 0.80 in the picture). A few blades close to the eye stay dark.

Open: 1871's leaves stand at about a third of the web's brightness. The web multiplies that year's
sky by six, which its scene file calls a grade and not a measurement, and that is not copied here.
The web also darkens a flower's head in its shader; here the heads of 1835 are paler than there.

The first picture of a run is lit by a sky without clouds, so `year_stills.py` throws it away. A
visitor does not see that: in the packaged 1904 slice, shade starts a little too bright and
settles within about two seconds (measured once, on one Mac).

## Surfaces the web adds in its shaders

A glTF holds a colour and a picture. Much of what a visitor sees near by, the web adds in shader code. These
are built again as Unreal materials; the numbers, pictures and rules are the web's own files, read or run at
import, and a number that has moved stops the import. Where a surface is a formula, its text is the web's own, turned
word by word from the browser's language (GLSL) into Unreal's (HLSL); a word, a function or a picture that the translation does not
know stops the import too. All of them show a dry summer's day: no snow, no fire, no lamps, and lit windows stay out.

Every year, or several:

- **Ground baked from above** (`ground_grain.py`): the grit of a road and the blades of the prairie, two tiles
  of 1.6 m, as light, dark and relief. Which of the two a place wears goes by its colour: a green at 0.92 of its
  red or less is bare, at 1.06 or more is grass. Those two bounds are set by eye.
- **Strips that run out** (names with `_softedge_`): the corner's share of the strip, as a grain that successive frames smooth out.
  A still picture magnified shows the grain.
- **glTF's `normalTexture.scale` and `occlusionTexture`**, which the year's surfaces used to drop: 1904's
  streets, walks and yards and the railway's ballast have both.
- **The river and the lake** (`web_water.py`): colour, waves and wind patches come from `terrain.js` and 1871's `river-water-1871.js`,
  its brown river with the plume in the harbour included. Unreal mirrors the real bank and sky, as strongly as the web's formula
  gives its picture of the sky; a wave too small for a pixel makes the water rougher. The small ripple shakes the mirror by the web's
  tenth, and not at all past 120 m: whole, as every year but 1893 had it, it threw the houses on the far bank up into the sky.
- **Photographed surfaces** (`web_photos.py`; `photo-surfaces-1871.js` and `groundMaterial` in `landmarks.js`: the stand-in grounds of
  1871 and 1904, 1871's landmarks): brick, boards, dirt, cinders and the rest, and in 1871 the mud, coal and shore stones of the yards.
  `TEXCOORD_1.x` is a corner's photograph: -1 is none, 16 to 31 a heap (`heap-surfaces-1871.js`), 32 more the shore's stones on top
  of it, 64 more a beach. The material's record has `scale`, `bump` and `soot`; a strip blended over two grounds (`context_ground_edges`)
  also `edge`, its strength. Its shader says how much of it is there, and that is drawn as a grain (`PhotoEdge`).
- **The painted house fronts of 1904 and 1933** (`web_fronts.py`): storeys, windows, doors, shop fronts and brick are
  arithmetic in the web's shaders (`context.js`, `south-walls-1933.js`), read from there and turned into Unreal's
  language word by word, never typed in again. One thing is added: a pane is smooth and mirrors the sky, where the
  web paints it dark and matte. 1933's houses are shown by day alone; in an export
  without the web's random number for each house they take one from colour and height, and doors and blinds stand elsewhere.

1812 and 1835:

- **Walls, roofs and chimneys of the building models** (`web_relief.py`): clapboard, hewn logs, shingles, roof
  boards, brick and clay at their real size, with relief, roughness and how much sky a joint sees. `wall-grain.js`
  says, building by building, how much of the wood shows through the paint, `masonry-surfaces.js` which chimney is
  brick and which clay. Only 1812 and 1835 have such walls. Many are wound inwards, so the normal is turned to the eye.
  The soil that stains the foot of a wall and of a stockade's pickets is the web's own formula, by the height over the
  building's foot. Every picket is stained equally high, where the web varies it by up to 12 cm.
- **The town's turf of 1835** (`ground_grain.py`): the web's 2 m sheet of cropped blades, over the grass where the
  web's own zone finder puts the town. The baked picture holds the web's mean, so the sheet goes on as a share of it.

1871 and 1904:

- **The town of 1871 and the works of 1904** (`web_patches.mjs`, `web_patches.py`, `tile_patches.py`).
  - What: soot by the district's smoke, rain streaks under sills, washed brick and mud splashed up the walls (`city-weather-1871.js`);
    mud, dung, wheel lines and grime on thirteen pavings and the back lots (`street-surfaces-1871.js`); smoke, greying and dirt on the named
    buildings (`structure-wear-1871.js`); rust and streaks on landmarks, goods and the piers of the railways' bridges (`weathering.js`); lumps
    of coal and the boards of a pile (`heap-surfaces-1871.js`); the earth and boards of the boxes round the street trees
    (`street-trees.js`); the ponds (`ponds-1871.js`); 1904's wheel tracks (`street-grid.js`) and the
    brick and boards of its coach houses (`alley-finish-1904.js`).
  - How: these texts are put together from parts as the page runs, so they are not cut out of the files. Node runs the web's own function
    on an empty material and keeps the text, every number and every picture it would have sent to the GPU. Which wear a wall, a landmark, a
    heap or a pier gets is read where the web makes it, and so are the rows of houses the soot and the back lots are drawn from. Which
    material wears which surface is in `web_patches.NAMED` and `FINISH`.
  - What the export brings: a heap's kind, the place across a roadway and a pond's depth as `TEXCOORD_1`. The material's record names it
    (`second`), and a mesh without it keeps its plain surface. The walls of the shop fronts are laid on with colours up to 2.6, and a file's
    corner colour ends at 1 (Unreal keeps 8 bits of it). So the export writes the house's own tint, whose bytes are the seed of its age and
    paint, puts what is above 1 into the fourth number, and says the family's colour (`over`), which the material lays on. An export without
    it shows those fronts too dark (brick at about a half).
  - Cost, on a small piece of Clark Street at 1920 by 1080 (editor binary, M5 Max, other jobs running): the GPU took 6.6 to 6.7 ms with these
    surfaces and 6.5 to 6.8 ms with plain ones, two runs of each. Standing close to a wall, where its photograph is read up to three times,
    was not timed.
- **The lagoon in Lake Park** (`web_lagoon.mjs`, `web_lagoon.py`), laid over 1871's water: silt brown, the shelf, the wandering shore and the
  wind. The web's function finds the shore in the year's own heightfield.

1893, the fair and downtown:

- **The 1893 fair's and downtown's paving** (`web_paving.py`): dust, grit, single stones, the tread of the crowd with its
  scuffs, and a boardwalk's joints and nails. The web also tips each stone a little in the light; that is not carried.
  The bricks of the edging and the slabs of the courts are `fair-walks.js`'s joints, laid out from where the point is in the town.
- **The 1893 fair's finishes** (`web_fair93.py`, `tile_capture_1893.js`).
  - What: the photographs, the joints of boards and stones and the windows with a room behind them (`fair-photo-1893.js`,
    `fair-openings-1893.js`), and the coats of the halls, the Administration Building, the Peristyle with the stone bridges, the wheel, the
    shops and the benches (`fair-materials-1893.js`), each its own surface. A hall wears coat and photographs, as on the web. An export whose
    page put no photographs on the halls calls them `fair_coat_hall`, not `fair_coat_photo_hall`; they are drawn with them all the same.
  - How: the web's text, with its `#ifdef`s settled for each kind. The coat's picture is made by the web's own function in node. What the web
    works out at a corner is worked out here at the point seen. Metres are counted from the middle of the fair, so the grain of a photograph
    starts elsewhere than on the web.
  - What the export brings: the record's `corners` says what a corner holds, and an export without it is refused. The face's own normal comes
    in two more coordinates, because an imported normal has eight bits and a joint three hundred metres from the middle would tremble. Round
    pieces are lit by the web's round normal, which is written as the corner's. A pane of a crystal roof brings its kind and its corner's
    place on the pane as numbers of their own: packed into one they would blend into other kinds between corners.
  - Cost, with the surface filling a picture of 3840 by 2160 (M5 Max): 0.2 ms to draw a hall's or a photographed wall. The glass of a hall's
    doors took 2 ms more in mirrored rays nobody could see; `slice_rules.py`, `MIRRORS_UNTIL`, leaves them out in 1893.
- **The waters of the 1893 fair** (`web_basin.py`, from `fair-water-1893.js`): a share of the sky kept from straight above, the short
  waves that shake the picture in the water, and the bed in the shallows with its wet edge, from the web's own picture of the depth,
  made in node from the terrain. The palaces in the water are Unreal's own mirror, not the web's twelve boxes. The surface is part
  metal there, because a plain one mirrors eight hundredths at most; what it mirrors and what it sends back add up to the web's in every
  colour, but what it sends back is nearly grey: the water's green tints the mirror instead, by some three hundredths.
  Not carried: the wakes of craft under way.

1933:

- **1933's South Side** (`web_south.py`): windows, doors, brick, stone and slate of the seventeen named buildings
  (`south-halls-1933.js`, `south-hospitals-1933.js`, `south-churches-1933.js`, `south-landmarks-1933.js`), and the risers of the
  steps, the yards, lawns, posters and weeds of `south-fabric-1933.js`. The formulas are the web's text, turned into Unreal's
  language at import. What the web hangs on each corner for them travels as `COLOR_0.a` (the family) and `TEXCOORD_0` to `_3`; the
  material's record says which number lies where (`numbers`). By day only: lit windows stay out. The steps, yards and lawns
  lie over 1933's ground, the next point.
- **1933's grounds, walks, finishes, steel fence and show windows** (`web_fair33.py`, `web_fair33.mjs`, `tile_fair33.py`).
  - What: cement, asphalt, cinders and gravel with their joints, patches, cracks and oil (`ground-materials-1933.js`), the tread, dust, wheel
    marks and grit of the walks and roads (`fair-walks.js`), boards, paint, stone, metal and window bars of the fair's buildings
    (`fair-materials-1933.js`), the sheets of the fence (`edges-1933.js`) and the panes of the showrooms (`showrooms-1933.js`). A pane mirrors
    the sky here; the web paints half of that light on, which is left out.
  - How: the import runs the web's own functions in node, takes the shader text they end up with, leaves out the parts that a surface does not
    switch on and turns the rest into one Unreal node. One master stands for each set of switches; strength, relief, tint and bond are numbers
    on the material's instance. The pictures are the web's as well: ten grounds of 256 pixels and sixteen finishes of 512 that it makes as a
    page loads, each one stack in Unreal. The finishes are baked from four photographs, which the import opens with Pillow; without it the
    import stops and says so.
  - What the export brings (`tile_capture_fair33.js`): a finish has four bytes a corner. Three are the same all over a face and travel as two
    whole numbers in `TEXCOORD_0`, or in `TEXCOORD_1` where the finish wears the sheet of windows; the fourth, the height over the ground, is
    `COLOR_0.a`. The car tracks run to 5.7 km, more than a coordinate of 16 bits holds to the centimetre, so each triangle is moved back by
    whole eights of metres and `TEXCOORD_1.x` says how many.
  - Where the grain lies: cars, coaches, fences, walls and steps have it along their own sides, as on the web; steps are written out where they
    stand, so theirs begins at another spot. On the upright lip of the brick edging the web carries its picture on down the face; the import
    takes how far down from the shade the web gives the lip (`fair-curbs.js`), and stops when that shade or fold is another.
  - Cost, against the same nine tiles with the shaders' work taken out, runs of the two taken in turn (one run differs from the next by more
    than the cost): standing at two spots 0.5 and 0.6 ms of the GPU's time a frame at 1920 by 1080, 0.6 and 1.0 ms at 3840 by 2160; walking
    0.1 to 0.6 ms. The shaders themselves are 0.1 to 0.2 ms of it, the rest is the engine's gathering of bounced light.

### How a translated text is tested

A translation can keep every word and still lay a picture askew. So `test_unreal_slice.py` works out both texts, the web's and Unreal's,
in Python for the same spots, and holds colour, relief, roughness and metal against each other. Three files do that, each for the texts of
its own years, because they come to a derivative and to the nodes round a text in three ways:

| File | Years | Used by |
|---|---|---|
| `tools/shader_run_1871.py` | 1871, 1904 | the tests themselves |
| `web_slice/shader_run_1893.py` | 1893 | `shader_fair93.py` (finishes) and `shader_basin.py` (waters), on pieces that `shader_cases.mjs` has the web's own code finish |
| `tools/shader_run_1933.py` | 1933 | the tests themselves |

None of them says what a compiler or the engine makes of the text, or how fast it is.

### The list of what a shader adds

Each web file that changes a material's shader leaves its name on the material as the page loads (`web_shaders.mjs` puts a few lines
into the served three.js; the web's own files stay as they are). The export compares these names with `web_shaders.json`, which says
for each file, and where needed for each material's name, one of four things: `as` the Unreal surface that carries it, `by` another way
in which it arrives, `gone` when it shows nothing on a summer's day, `gap` when it is missing. A material with a file that no line
answers for stops the export, with its name and area. A ground that is baked from above is asked too, as
`baked from above: <layer>`: its picture holds what the shader paints straight down, but nothing the shader draws only at a flat angle. The gaps stand in the manifest with their area
(`unsupported.shader_patches_not_carried`), the promises in `web_shaders.claims`. The importer refuses a promise it has no surface for, and
stops when a promised surface was not put on.

What each year still lacks, from the seven whole years as the web stood on 1 January 2027. The number is the area in square metres of
all material that the file changes, not of the spot where the effect shows: the lagoon's file changes the whole lake's material, a cut
over two ramps every street's. Models of buildings count with all their triangles.

| Missing | Web file | Area, m2 |
|---|---|---|
| the opening in the street over the tunnels' ramps, and the lamplight inside | `tunnels-1871.js` | 1871: 80 M |
| relief of the bark within arm's reach | `bark-detail.js` | 1812: 610,000; 1835: 367,000; 1871: 4.7 M; 1893: 863,000; 1904: 225,000; 1933: 50,000; 1893 downtown: 13,000 |
| single bricks swapped and tinted, so that the brick sheet does not repeat | `brick-bond.js` | 1812: 288; 1835: 1,000; 1871: 593,000; 1904: 59,000; 1933: 1,000; 1893 downtown: 48,000 |
| wheel cuts in a dirt street and their banks, finer than the ground's picture; the street itself is in it, and ground_grain.py lays the grit | `streets.js` | 1835: 235,000 |
| leaves in the mass of a hedge, and its sprays in the wind | `hedges-1933.js` | 1933: 203,000 |
| the bulge of a hedge, up to 10 cm | `lots-1871.js` | 1871: 97,000 |
| mud, dung and grime on the ground the fire of the evening before cleared, and on a paving without a surface of its own | `street-surfaces-1871.js` | 1871: 84,000 |
| road dust, rust and faded paint on the horse cars and the trains | `weathering.js` | 1871: 6,000 |
| depth in the sash and panes, and the bolts of the straps, on 1904's coach houses and stables, within 26 m | `alley-finish-1904.js` | 1904: part of 44,000 |
| rooms behind the windows of the town's fronts, which are pictures made only when the web is published | `city-weather-1871.js` | 1871: not measured |
| walls of tanks, stacks and gas holders lit as curves instead of side by side | `landmarks.js` | 1871, 1904: not measured |
| boards, hoops and sacks drawn on the goods along the river | `river-front-1871.js` | 1871: 61,000 |
| the pressed lines of cart trails and footpaths, finer than the ground's picture; the yards are in it, and ground_grain.py lays the grit | `yards.js` | 1812: 60,000; 1835: 61,000 |
| paint, wood and metal of the trains' cars | `train-stock-1871.js` | 1893: 40,000 |
| light through petals, the vines on a house and the mass of a hedge | `leaf-light.js` | 1904: 13; 1933: 40,000 |
| shade behind the panes and worn edges, grooves and nail heads on the early towns' windows and doors, within 24 m | `early-architecture.js` | 1812: 146; 1835: 18,000 |
| grain of the planks and lit cabins of the vessels | `vessel-model.js` | 1812: 136; 1835: 4,000; 1893: 1,000 |
| boards of the few houses that come from the web's drawing instead of their model | `wall-relief.js` | 1812: 3,000; 1835: 2,000 |
| Glessner House's roof tiles, calmed from afar | `glessner-roof-filter.js` | 1904: 1,000 |
| putty, bars and a broken sky in the panes of the glasshouses, within 35 m | `glasshouse-finish.js` | 1904: 988; 1893 downtown: 28 |
| boards, grain, cut ends and the damp line at the water on the wharves' timber | `wharves.js` | 1835: 2,500 and more; the others not counted yet |
| bare earth, roots and fallen leaves at the foot of every tree and garden plant, within 15 m of the eye | `plant-ground.js` | all years with plants: not measured, it goes with the eye |
| water of the Cascades of the Months, and the light in them | `esplanade-1933.js` | 1933: 734 |
| water of the Chrysler pool and what it mirrors | `chrysler-pool-1933.js` | 1933: 657 |
| water of the small pools | `fair-furnishings.js` | 1933: 572 |
| grain of the boats' wood | `crossings.js` | 1812: 212 |
| bent and mirrored light in Glessner House's panes | `glass.js` | 1904: 178 |

And what the table promises and Unreal draws:

| Surface | Area, m2 |
|---|---|
| `Water` | 1812: 86 M; 1835: 86 M; 1871: 2614 M; 1893: 92 M; 1904: 111 M; 1933: 371 M; 1893 downtown: 220 M |
| `Crown` | 1812: 24 M; 1835: 15 M; 1871: 163 M; 1893: 26 M; 1904: 7.1 M; 1933: 2.8 M; 1893 downtown: 436,000 |
| `City1871`, the four `Front1871…` and `Parts1871` | 1871: 52 M |
| the thirteen `Street1871…` and `Street1871Yard` | 1871: 22 M |
| `Front1904` | 1904: 10 M |
| `Front1933` | 1933: 5.7 M |
| `Yard1933` | 1933: 4.4 M |
| `PhotoGround` | 1871: 4.2 M; 1904: 4.2 M |
| `Photo1893` | 1893: 3.6 M |
| `Surface1933` | 1933: 3.4 M |
| `Hall1893` | 1893: 3.3 M |
| `Walk1933` | 1933: 2.3 M |
| `Works1871`, on the building models | 1871: 2.2 M |
| `Landmark` | 1871: 1.9 M; 1904: 2.0 M |
| `Finish1933` | 1933: 1.7 M |
| `FairStreet` and `FairStreetWorn` | 1893: 796,000; 1893 downtown: 340,000 |
| `Tree` | 1812: 524,000; 1835: 672,000 |
| `Lawn1933` | 1933: 239,000 |
| `Leaves` | 1812: 189,000; 1835: 10,000; 1904: 494; 1933: 180,000 |
| `PhotoEdge` | 1871: 150,000 |
| `Goods` | 1871: 145,000; 1904: under 100 |
| `Hall1933` | 1933: 111,000 |
| `Admin1893` | 1893: 111,000 |
| `Heap1871` | 1871: 104,000 |
| `Hospital1933` | 1933: 93,000 |
| `Stone1893` | 1893: 77,000 |
| `Card` | 1871: 36,000; 1904: 55,000 |
| `Steps1933` | 1933: 52,000 |
| `Ride1893` | 1893: 45,000 |
| `Alley1904Brick`, `Alley1904Rubbed` and `Alley1904Timber`, on the building models | 1904: part of 44,000 |
| `Pond1871` | 1871: 30,000 |
| `Asphalt1904`, `Macadam1904` | 1904: 19,000 and 17,000 |
| `Church1933` | 1933: 15,000 |
| `Fence1933` | 1933: 15,000 |
| `Weeds1933` | 1933: 10,000 |
| `Shops1893` | 1893: 9,000 |
| `Landmark1933` | 1933: 7,000 |
| `Pane1933` | 1933: 3,000 |
| `Bridge1871` | 1871: 2,500 |
| `Poster1933` | 1933: 2,000 |
| `Furniture1893` | 1893: 700 |

Known fault: the shade under close rows of trees is too dark, 1904's Glessner block about 1.5 to 6 times against the
approved slice. Lumen's simplified shape of a crown lets too little of the sky's light through. Leaving the trees out of those
shapes makes the same walls four to seven times brighter than the web's, so they stay in.

**The middle cards** (`flora-mid`). Among its tufts the web stands a lattice of cards that turn their face to the visitor, four to a
cell of 1.55 m; the tufts end at 31 m, going over their last 9, and the cards go on alone to about 62, going over their last 20. The
packing reads these distances out of `flora.js` (`midRings` in `plants_pack.js`; a text that says them otherwise stops the export),
takes the cards from the page and holds each tuft's and card's ring against them. Each card shows from the visitor on: the web holds
back those nearer than 4.5 to 7.5 m, by a rank of each card's own, and ours stand there too, among the tufts. A card has its full
blades to 22.9 m and the web's three-bladed form from there. `import_plants.py` gives them `M_Year_Sward_Mid`. It turns its face,
but the sun and the sky light it by the normal it had before, leaning south, as on the web; only what shines through goes by the turned
face. The far clumps had both turned until January 2027, and stood too dark wherever the visitor looked towards the sun. Until January 2027 the
tufts went on to 62 m as upright cards that did not turn, and no card stood among them. Left out: the first band of far clumps, one to
11.6 m2 from 16 to 62 m, which no few eyes see whole. The ground plants are left out of Lumen's scene, where
they were photographed as sources of bounce light; with the cards that had cost 0.7 to 1.0 GB and slow frames, and the pictures are the
same without it.

**The far prairie** of 1812 and 1835. Past the middle cards (62 m) the web stands a wide clump here and there, one to a cell of 2.3 m
out to 88 m and one to 9.5 m out to 175 m (`TUNE.far.bands` in `flora.js`). They come with the packed plants: each has a ring of its
own, the metres to which and from which it shows, read from the page and held against the web's numbers, and each is seen by three
eyes or more, which must agree that it is there. In Unreal a clump turns its face to the visitor and comes and goes over 8 m, as on
the web (`M_Year_Sward_Far`, made by `import_plants.py`). Left out: the flower heads on the clumps, a pixel or two wide. Still different: the last strip of grass before the horizon is about a sixth darker than
the grass before it, on the web a twenty-fifth; it is not a shadow, and its cause is not known.

**The ground's own far prairie** (`FAR_SWARD_FRAGMENT` in `terrain.js`). From 7.6 m on, and wholly from 31, the web lays the communities'
colours over its ground, with the prairie's patches and the blades once more, eleven times as large, which a flat view draws out into
long streaks. At the visitor's feet there is none of it. A tile's picture is taken from 40 m up, where all of it lies, so until January
2027 a sand ridge was green underfoot. The exporter now takes the picture without the layer, and a second one, `<tile>_far`, half as
fine, of how much of each spot the layer covers at its fullest: paths and wet ground are told apart there. The web's map of colours
(`sward/ground.bin`), its distances, its gain and the ground's own colour stand in the manifest as `far_layer`; `ground_grain.py` has the
formula and stops if one of its lines in `terrain.js` has moved. In the GLB the second picture hangs in the slot for occlusion at
strength 0, so that another viewer shows nothing of it. An export with the layer in its pictures is refused: export that year again.

Not carried, besides the list above: which bare ground in the 1835 town is worn turf and which is road, so all of it has the road's
grit; the prairie's gold and green runners.
