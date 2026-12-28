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
  `[x,y,z, qx,qy,qz,qw, sx,sy,sz]`, with the web's tint `r,g,b` after them where it has one.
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
  far that moves a leaf.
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
- **Roads that overlap** (1904's crossings) lie within a millimetre of each other, and the web
  draws the higher-ranked one last. Here each is raised 5 mm for each level it has. 1871's setts,
  wood block, walks, working grounds and lanes are raised a few millimetres in the web's order too
  (`LAID` in `tile_capture.js`), and the lanes over a working ground are cut to follow it. `tile_sources.py` counts the points where two pavings still lie
  within a millimetre, and fails above 1 in 10,000 (two slopes that cross always share a line). The worn fade the web lays where two pavings meet is not carried.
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
changed under a build. They are derived data and are made, in the background, when the level
is next opened, run or cooked with the project's own settings. `measure_year.py --fields`
lists which meshes have one, and `--fields-off` is its control.

In the level, a tile's meshes are one actor each and its placements are instanced components
of one actor, tagged `ChicagoTiles`, `year:`, `unit:` and the layer; a building carries
`structure:<id>`, its grade, and `review_required` where the record does. (`touches_removal` is a household's flag, and no household is carried.)
Streaming cells are the tiles (200 m, loaded within 1,200 m; `--loading-range`), also in a level
that was there before. `verify_tiles.py` reads a level back and holds it against the
export, which `tile_sources.py` has held against the records and the web's own triangles; `measure_year.py` takes frame time and memory;
`year_stills.py` draws a year from the eyes the web's own stills were taken from. Assets are
under `/Game/WebSlice/<year>`, so `materials.py` finds them as it finds a slice's.

Two differences a read-back shows are not faults. The level holds 10,120 to 12,832 fewer triangles
than the export, all in the far water of `outer`: the web draws it as rings round the eye, and where
a ring leaves the water's rectangle it folds flat, into triangles with two corners at one place, which
Unreal drops. And where the measured field ends (the lake, the field's edge) the export records a ground
height of 0 to compare with, though the ground is drawn at its own height there and stands there in the level.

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

The sky light catches the sky once, when the level opens. Refreshed all the time, as before, it drew the
clouds into its picture every 16th frame, and those frames took about 16 ms longer (1904, M5 Max,
1920x1080). Whatever changes the hour, the weather or the clouds in a running level must call Recapture
Sky on `SkyLight` (`USkyLightComponent::RecaptureSky`, also a Blueprint node); nothing does so yet.

Not measured, or not checked:

- The cover and density of each kind of cloud are set by eye against the web.
  A `clear` sky was never drawn.
- What a leaf keeps, passes on and hands to the inside of a crown is tuned at four views.

Light comes through leaves, reeds and grass (`slice_rules.is_leaf`), yellower where the leaf is
green; a petal passes on its own colour. Under a closed sky the inside of a crown or a stand of reeds
gets six times the share it gets on a clear day. That stands for something the web does and the sky does
not: it sends its full sun through every blade in all weathers, which is half of all the light on
1835's reeds. Its cattail heads are orange for the same reason; here they have the same colour and less
light, and look dark brown. Seed heads and stalks have no gloss, as in the web.

Open: 1871's leaves stand at about a third of the web's brightness. The web multiplies that year's
sky by six, which its scene file calls a grade and not a measurement, and that is not copied here.
The web also darkens a flower's head in its shader; here the heads of 1835 are paler than there.

The first picture of a run is lit by a sky without clouds, so `year_stills.py` throws it away. A
visitor does not see that: in the packaged 1904 slice, shade starts a little too bright and
settles within about two seconds (measured once, on one Mac).

## Surfaces the web adds in its shaders

A glTF holds a colour and a picture. Much of what a visitor sees near by, the web adds in shader code. These
are built again as Unreal materials; the numbers, pictures and rules are the web's own files, read or run at
import, and a number that has moved stops the import.

- **Ground baked from above** (`ground_grain.py`): the grit of a road and the blades of the prairie, two tiles
  of 1.6 m, as light, dark and relief. Which of the two a place wears goes by its colour: a green at 0.92 of its
  red or less is bare, at 1.06 or more is grass. Those two bounds are set by eye.
- **The town's turf of 1835** (`ground_grain.py`): the web's 2 m sheet of cropped blades, over the grass where the
  web's own zone finder puts the town. The baked picture holds the web's mean, so the sheet goes on as a share of it.
- **Walls, roofs and chimneys of the building models** (`web_relief.py`): clapboard, hewn logs, shingles, roof
  boards, brick and clay at their real size, with relief, roughness and how much sky a joint sees. `wall-grain.js`
  says, building by building, how much of the wood shows through the paint, `masonry-surfaces.js` which chimney is
  brick and which clay. Only 1812 and 1835 have such walls. Many are wound inwards, so the normal is turned to the eye.
- **The 1893 fair's and downtown's paving** (`web_paving.py`): dust, grit, single stones and the tread of the crowd.
- **Strips that run out** (names with `_softedge_`): the corner's share of the strip, as a grain that successive frames smooth out.
  A still picture magnified shows the grain.
- **glTF's `normalTexture.scale` and `occlusionTexture`**, which the year's surfaces used to drop: 1904's
  streets, walks and yards and the railway's ballast have both.

Not carried: which bare ground in the 1835 town is worn turf and which is road, so all of it has the road's grit;
the brick sheet's bricks swapped about and tinted one by one; the prairie's gold and green runners; the soot,
rain and mud of 1871's walls (`city-weather-1871.js`); its river's murk and waves (`river-water-1871.js`: Unreal's
water is one flat, opaque colour, on which a building's shadow has a hard edge); the walks, hedges, house
fronts and wall finishes of 1933.
