# Walking up to the Prairie district buildings in July 1893

[The downtown register](PRAIRIE-AVENUE.md) places 161 borrowed exteriors and four individually dated models. Of the 165 models, 72 already have usable exterior walking surfaces in the Prairie door inventory. Reviewing the other 93 models added 66 surfaces in the downtown scene. That brings the total to 138. The eleven simpler fronts retain their own steps.

These measurements describe the model geometry. The reconstruction of an entrance in July depends on the same address and date evidence as the exterior. A walk to a landing implies neither public admission nor an open door. The downtown scene borrows no door behavior or residents.

## Reading the models

The generator reads the actual GLB named by each downtown record. It skips structures with an existing floor in the shared inventory. Most of the missing surfaces were on Indiana and Calumet avenues or the cross streets.

The existing Prairie rasterizer samples the model plan at 10 cm intervals. It follows connected surfaces from grade with rises up to 30 cm, rejects obstructed cells and records tread heights in centimetres. It includes blocking edges beside the steps. The renderer transforms those surfaces with the same building matrices that place the meshes. Only successfully loaded buildings contribute steps. A floor from the shared inventory takes precedence.

Sixty-four of the new surfaces pass the usual 40 cm minimum total rise. Two low features warrant individual exceptions. The sill at 213 East Twentieth rises 18 cm and the Illinois Central platform at Sixteenth rises 30 cm.

## Where the approach matters

At 213, 215 and 217 East Twentieth the doorway recesses extend 11.5, 30 and 11.5 cm behind the front plane. Their short top treads leave insufficient room for a walker with a 34 cm shoulder radius against a straight wall. The walking boundary follows each recess up to the closed leaf. The compiled footprint stays intact.

At 212 East Twenty-second the 1891 Greeley–Carlson atlas puts a frame structure just east of the 2133 Indiana corner block. The later Sanborn sheet 35 suggests a dwelling. Its use and door position in July remain uncertain. The borrowed draft places a 2.4 m flight through the corner block. For July the model turns halfway around the centre of its 9.99 by 17.89 m rectangle, putting the entrance in the open yard to the east. The test compares all four walls against the original placement and checks the stair against the other 164 models. The source model and the 1904 placement stay unchanged.

The test at 1615 Indiana follows the exposed part of the flight beside the projecting front. At the Hanford house on Calumet it passes between the stone posts. The tested stairs at 1821, 1825 and 2115 Indiana are at the rear.

The [cross-street review](PRAIRIE-CROSS-STREETS.md) adds the existing grid at 1601 Prairie and six more measured landings on Sixteenth, Eighteenth and Indiana. The livery and six rear buildings have no qualifying flight.

## Estate approaches and limits of the measurements

The 1.30 m porch of the Dexter frame house and the 1.40 m landing of the Pullman palm house use two measured grids. The [estate study](PRAIRIE-ESTATES.md) also tests walking through the garden gate south of Eighteenth. The five stable buildings and five parts of the private park have no separate stair grid.

The Spalding house at 1637 uses the existing measured 2.3 m landing. The glasshouse at 1905 rests on a stone bow above grade and has access from the house alone.

The draft houses at 1703, 1917 and 2009 Indiana and 1836, 1910 and 2114 Calumet lack a measurable flight at the projected front. At First Presbyterian Church, the 2133 Indiana corner block and Glessner House the review also found no qualifying exterior flight. These are limits of the present assets and measurements. They leave the historical approaches open to further study.

## Verification

Run these after compiling the downtown scene. Omit `--check` from the generator to refresh the derived file after a change to the assets.

```sh
python3 tools/build_prairie_stairs_1893.py --check
python3 tools/test_period_models.py
python3 tools/test_prairie_loans.py
node tools/test_prairie_loans.mjs --stairs
node tools/test_prairie_walks_1893.mjs
```

Both full and light tests use the ordinary walking controls for a round trip from nearby ground to one landing per grid and each retained timber porch. They check arrival height, step size and return to grade. They do not establish a continuous route from every sidewalk to every entrance.
