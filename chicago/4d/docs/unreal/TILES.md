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
  is kept is what the web draws to a visitor there. Its far stand-ins are never read.
  `notes.readBeside` has the counts. What the city deals freshly round the walker himself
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
  fails on a difference with no reason. Run it on each whole export. It counts pieces and not
  triangles: a piece that stands with sides missing, or whole where the web draws it otherwise,
  passes. Nothing here yet holds a layer's triangles against the web's drawing.
- **Known faults**, found by such a comparison after these exports were made:
  - 1871: a mesh with one material whose shape is split into groups is read from its first group
    only, so a box has one side of six. 190 meshes of the railway (crib headers and piles, deck
    stringers, braces, caps and piers, bumpers, switch targets, turntable: 83,464 of 330,864
    triangles stand) and 28 of the tunnels (192 of 576). No mesh of the other three years.
  - 1871: the Lull & Holmes planing mill stands whole. It burnt the night before, and the web draws
    its ruin.
  - 1812 and 1835: a fort's parade carries a flat slab of earth from its model, where the web lays
    trodden ground; and a fort's gates stand twice, shut in the model and shut as the web hangs them.
  - 1812: the first fort's covered way has four passages that stand open in the web, and are shut here.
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

The light follows the scene's own hour (`tile_frame.py`, with `slice_rules.daylight` and the
slices' local exposure). It is stamped apart: a change of light brings in the unit
`frame/year` alone. Nanite stays off: its fallback mesh had kept 251
of 1.3 million ground triangles for collision.

Sunlight comes through the leaves by the same rule as in a slice (`slice_rules.is_leaf`), in a
material of its own. Open: crowns seen from below are still about a third as bright as in the web
(1904, Prairie Avenue).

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
export, whose pieces (not their triangles) `tile_sources.py` has counted against the records; `measure_year.py` takes frame time and memory;
`year_stills.py` draws a year from the eyes the web's own stills were taken from. Assets are
under `/Game/WebSlice/<year>`, so `materials.py` finds them as it finds a slice's.
