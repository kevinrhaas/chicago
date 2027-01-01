# What could travel to July 1, 1893?

From `chicago/4d`, run

```sh
python3 tools/structure_timeline.py --date 1893-07-01 --terrain e1893_downtown --streets --output /tmp/chicago-1893.json
python3 tools/test_structure_timeline.py
```

The inventory reads every structure phase, including phases without a scene or asset. Use another date and terrain epoch for a different comparison. The export includes the UTM coordinates, local placement, named sources, evidence dates, building and loss claims, fire effects and asset paths by scene. The terrain test checks the placement point. A renderer still needs to check the full outline against land, water, streets and neighbors.

At this reading the project has 1,391 structure records and 1,392 phases. 628 placement points fall within the extended downtown rectangle. One early tavern phase has a symbolic location only. The Sauganash frame block in 1835 and the earlier log cabin have distinct histories. Selecting the cabin should never retrieve the later block’s mesh.

## Reading a date

* A phase covers both endpoints. Some endpoints record the date of a directory, a plan, or the end of a project scene. Only an explicit beginning or ending fills the corresponding phase event. A phase ending can also mean a remodel. Unknown demolition dates stay empty.
* The original construction claim retains its grade and note. An estimated 1866 date attached to an 1871 directory entry is a reconstruction. Preserve the directory’s own date as evidence.
* [Great Fire outcomes](FIRE-SITES.md) are joined by structure ID for phases spanning the fire. A collapsed building, a shell with standing walls, a pumping station with a burned roof and a survivor require different decisions. Surviving the fire proves very little about 1893 on its own.
* [The identity register](../../../../../data/traces/structure_lifetimes.json) supplies independent observations and bounded events. A date pair bounds one event. An exact loss day is reserved for an account that supplies it. A date within the loss interval requires review. An interval bridged by dated evidence of the same building still requires a review of the visible fabric. Register decisions for July apply only to this scene.
* Six phase ranges cover the day without a same-year construction ambiguity. The Fort Dearborn monument has a year but no installation day in its record. It stays out. The Wheeler coach house has no independent confirmation for July here. [Rand McNally’s guide](../PRAIRIE-ESTATES.md) dates the Pullman palm house to 1892. It enters the reconstruction as a separately placed exterior.

## Following a site after a building is lost

Try the same query for `haven_school_1871`, `central_elevator_a_1871` and `central_elevator_b_1871`.

```sh
python3 tools/structure_registry.py --scene 1893_downtown --sites --id haven_school_1871
```

At Haven School the Board of Education records demolition in 1884 and the opening of a new school in September 1885. At the river, Elevator A burned in 1871 and was rebuilt in 1872. Their entries have empty `placements` lists. The separate `successor` field identifies the replacement, its construction year, its sources and its location in the selected scene. Elevator B survived the fire. Its later reconstruction appears in `placements` under the original identity.

The [dated review](../../../../../data/traces/structure_history/1893.json) links each replacement to one record in the compiled city. A link applies only on the reviewed date and in the named scene. The query checks the referenced building and its evidence. It never borrows the lost structure’s model. St Luke’s Hospital remains under review because the records leave open how much earlier fabric remained.

## Prairie Avenue

The scene references four earlier models by ID. They are Goodman, Shortall–Gregory, Glessner and Keith. The smaller pre-v4 Glessner exterior uses the original 1887 phase. A further 38 houses have enough independent identity evidence for reconstructed fronts. Earlier material includes Robinson’s 1886 atlas, The Land Owner, architect plates and the three numbered Prairie strips in [Rand McNally](https://archive.org/details/randmcnallycosbi00lawr/page/233/mode/1up). The timeline records the individual readings. At 1919 a substantial 1902 addition prevents reuse of the later outline. At 2013 the model is the replacement of 1894. The house at 2126 also postdates the scene.

Twenty more addresses have **estimated fronts**. For each, the [1893](https://archive.org/details/chicagobluebooko1893chic) and [1894](https://archive.org/details/chicagobluebooko1894chic) Chicago Blue Books agree within and across editions. The street and alphabetical lists must identify the same surname at the same number in both books. The canvasses started the preceding Septembers. These are four OCR readings from two editions of a selective register. They support a residential address around July, with no exact-day occupancy claim. A skipped address says nothing about vacancy. The compiler uses the [transcribed readings](../../../prairie-former-residents-3266/blue_book_prairie_readings.tsv) and outputs no names from them. The matching entries at 2013 are a useful counterexample to treating a matching name as proof of an unchanged building.

The 1911 Sanborn plans in the 1904 district survey, sheets 20, 28 and 35, register these estimates. The [earlier frontage review](../PRAIRIE-EARLIER-FRONTS.md) narrows two of these houses, adds six separate earlier dwellings and revises the floor counts and entrance layouts. Heights, roofs, construction and finishes are estimates in the 1893 view. These fronts use separate address IDs. Buildings identified from earlier views also use the registered block positions. Robinson’s outlines control 1609, 1611 and 1620, where the later insurance sheet alone would be misleading. The 2027 estimated block loses 7 cm of duplicate party wall at 2031. The 2035 block moves 1 cm south to clear 2033. Neither adjustment moves a source parcel.

The reduced models retain storey heights and roof families. Where evidence identifies an earlier house, the renderer also uses the front opening centers, entrance index, stone family and profiles for projecting bays from the Prairie kit. The automatic street projection depth is limited to 1.35 m and features that would cross a party wall or close a door are omitted. Sashes, railings, stairs, foundations and cornice details are approximations. No household, automobile, utility line, rear yard or later business is copied with a house.

## Streets and background buildings

The optional `--streets` table records all 141 downtown segments, including four returns west of Indiana Avenue. The three distances in metres measure start, midpoint and end against the closest line of the same name in each evidence class. An empty object means that survey supplied no matching name. The 1904 district grid is the source of the Prairie alignment, so a close fit there measures registration consistency. The separate regional grid often stops several blocks away. Neither series alone proves the street existed on the target date.

The survey counts 58,932 background buildings and 10,032 street segments in 1871 and 6,181 background buildings and 81 street segments in 1904. Background models can inform scale and materials. A coordinate match cannot identify the same structure. The [drive to Prairie](PRAIRIE-STREETS.md) uses 32 new segments on nine streets. The tests compare the older route network with 182 later parcels and separately test the pedestrian walks. The [downtown frontage readings](FRONTAGES.md) separate atlas and directory names from estimates.

For regression checks, run `bash tools/check_1893_environment.sh`. For the [southern extension](SOUTH-FRONTS.md), compare the **St Mary’s** and **Central Station** stops. View the Prairie houses with the **1800 Prairie** and **2100 Prairie** stops in the downtown scene. Use Jump to return to the fairgrounds.
