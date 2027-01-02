# Prairie Avenue on July 1, 1893

Walk south in the downtown scene. The four named houses with dated models are Goodman, Shortall–Gregory, Glessner and Keith. Another 161 exteriors borrow geometry from the 1904 district. They carry evidence for the July reconstruction and a reference to the model used. The later occupants, business uses and camera locations stay in 1904.

## How an address qualifies

Start with [the structure registry](../../../STRUCTURE-REGISTRY.md), [the neighborhood inventory](../../CONTEXT-REUSE-1893.md) and the household reviews in `data/traces/structure_lifetimes.json`. A footprint inherited from another year cannot establish that a building survived. The compiler checks each entry in `data/traces/fairgrounds/1893/prairie-models.json` for an earlier source, a matching exterior, a usable position and conflicts with recorded dates. The Sears–Meeker entrance is part of a 1902 addition, so its 1904 model stays out.

The [estate review](PRAIRIE-ESTATES.md) adds the buildings beside the railway and distinguishes the two glass structures across Eighteenth Street from each other. The [cross-street and service-yard review](PRAIRIE-CROSS-STREETS.md) places fourteen more exteriors, including 1601 Prairie and the livery at 2129 Indiana. The address studies cover [Sixteenth to Eighteenth](PRAIRIE-NORTH.md), [Eighteenth to Twentieth](PRAIRIE-1800-1999.md) and [Twentieth to Twenty-second](PRAIRIE-2000-2200.md). The [earlier frontages](PRAIRIE-EARLIER-FRONTS.md) include six more dwellings where the 1904 models would introduce later changes. The model list gives the individual sources and remaining uncertainty, including Indiana, Calumet and the cross streets. The historical photos show particular dates and viewpoints. They do not establish every detail in July.

## Placement and walking checks

The downtown terrain and street grid continue through this area. Three small corrections of at most seven centimetres keep party walls clear. The Pullman palm house moves nine centimetres north to clear the house. The lodge moves two millimetres south to clear the garden range. The row at 213, 215 and 217 East Twentieth moves 1.43 metres south together to clear the sidewalk. The two rows on Sixteenth and Eighteenth move south by 2.90 and 1.45 metres. Two rear buildings move east by 27 and 34 centimetres to clear the service lanes. The precise July setbacks remain uncertain.

Of the 64 simpler frontages, 53 yield to a loaded model at the same address and eleven remain. The simpler frontage returns if the detailed asset fails. The [entrance survey](PRAIRIE-STAIRS.md) supports walks up to 138 model landings. Twenty-seven models have no separate measured flight, including the Field conservatory and the additional stables and garden buildings. All eleven remaining frontages have working steps. The map and the visitor share the same collision geometry.

Run the following in the 4D directory after compiling the downtown scene.

```sh
python3 tools/build_prairie_stairs_1893.py --check
python3 tools/test_period_models.py
python3 tools/test_prairie_loans.py
node tools/test_prairie_loans.mjs --stairs
node tools/test_prairie_walks_1893.mjs
python3 tools/compile_pictures.py
```
