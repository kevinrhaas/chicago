# Choosing an existing structure for another date

T-4270 helps the Prairie Avenue work check a candidate against the same records and mesh paths that the scene compiler uses. It inventories the named structure records, including their anonymous infill, unbaked phases and alternate versions. The inventory is generated in memory. It does not own an additional dataset, modify a scene, copy a mesh or date a procedural context building.

## Use

Run these from the 4D directory.

```sh
python3 tools/structure_registry.py --id cook_county_courthouse_1835
python3 tools/structure_registry.py --date 1893-07-01 --bounds 1000 -4000 1700 -2200 --eligible-only
python3 tools/structure_registry.py --date 1893-07-01 --id fort_dearborn_massacre_monument_1893
python3 tools/structure_registry.py --scene 1933 --id glessner_house
python3 tools/test_structure_registry.py
```

With no arguments, the command prints all records and their date evidence as JSON. With a date or scene, each phase has an `eligible` flag and a primary exclusion `reason` or `null`. Bounds apply to each phase’s reference point, in inclusive west, south, east, north metres from the project datum. Excluded rows stay in the report unless filtered by `--eligible-only`.

From another tool in `tools/`, build once and query as many dates as needed.

```python
from structure_registry import build_registry, select

inventory = build_registry()
rows = select(inventory, "1893-07-01", (1000, -4000, 1700, -2200))
assets = {row["id"]: row["asset"] for row in rows if row["eligible"]}
```

A date query proposes candidates. Use `scene="1933"` with that scene’s actual target date to apply its scope and version choices. A date query defaults to the canonical record. Pass `versions={"glessner_house": "pre-v4"}` to examine that explicit alternate instead. The compiler still controls membership, release, terrain seating, collisions and sidecars. The selector checks manifest identities and receipts without loading the mesh. File availability and bake freshness remain the job of the existing asset checks.

## Reading the evidence

- `record` points to the source record. `built` is the canonical record’s own construction claim, including its precision, confidence and sources, or `null`. A phase’s `documented_range` stays separate. A sighting, a change of use, a conversion or a date chosen to bound a model cannot establish construction or demolition on its own.
- `inventory_years` uses the 1835 ledger rule for each current scene year. `selected_scenes` uses the exact scene day, the shared phase resolver, membership and alternate labels. The first Cook County courthouse belongs to the 1835 ledger and misses the July scene. Its fall phase lacks a registered mesh. Both Sauganash Hotel phases remain inspectable in their overlapping 1831 interval, but neither wins that query.
- The phase must cover the day inclusively. Unreadable ranges, ambiguous coverage, unknown placement, other-layer geometry, fixtures and missing manifest receipts exclude reuse. Reconstructed dates or anonymous infill are limited to their selected scene years. An ambiguous construction span cannot establish a building before its latest possible year. A January 1 bound in that year without an explicit sighting or attested beginning cannot settle its installation day.
- The query starts at midnight Chicago local time. Recorded damage in `data/fire/1871.json` excludes the old exterior from the day after the fire starts. An unconfirmed site within a fire perimeter receives a risk exclusion. A named fire observation takes priority over a broader perimeter, as at the National Elevator. Survival by itself grants no additional years. The fire simulation still governs changes during the night.
- `data/jaunts/_names/demolished.json` supplies reported losses for individual houses. Reuse stops at the start of the reported year or decade. A coach house receives no automatic date from a principal house. The present status of Glessner House cannot extend its earlier exterior past the 1946 conversion.

On the July 1893 Prairie Avenue query above, six canonical models pass the date, reference-point and receipt checks in the initial data. They include the Pullman conservatory and Wheeler coach house. Both depend on inferred dates. Check their main buildings, approaches and other site evidence before admission. The monument at 18th Street has a construction year but no confirmed installation day for this query.

## Checking survival on a specific day

Use `structure_registry.py` to inspect phases, versions and mesh receipts. Check the same ID against the [dated reviews](RESEARCH/worlds-fairs/1933/STRUCTURES.md).

```sh
python3 tools/structure_registry.py --date 1933-07-01 --id pullman_house_1729_prairie
python3 tools/structure_history.py --date 1933-07-01 --id pullman_house_1729_prairie
```

Read `review` and its sources alongside the registry’s `reason`. Pullman’s house appears in the [1893 reconstruction](../data/traces/fairgrounds/1893/prairie-models.json). It was demolished in 1922. The 1933 review records parking on the lot.

The registry does not apply dated reviews automatically. A missing review leaves survival unresolved. Only a `direct` ruling can feed the 1933 exterior reuse pass, subject to scene and terrain checks. Reassess the evidence for each new date.

## Finding existing representations before adding a structure

Add `--sites` to group the results by canonical ID. Each entry retains the phase decisions and attaches the shared lifetime evidence, the named fire outcome, an exact-day review if available, and the places the compiled scenes use that ID.

```sh
python3 tools/structure_registry.py --scene 1893_downtown --sites --id plymouth_congregational_church_1871
python3 tools/structure_registry.py --date 1893-07-01 --sites --id ic_round_house_1871
python3 tools/structure_registry.py --date 1893-07-01 --sites --id pullman_house_1729_prairie
python3 tools/structure_registry.py --date 1933-07-01 --sites --id pullman_house_1729_prairie
```

A date includes compiled placements in every scene on that day. Read the phase reference point separately from the coordinates of a reconstruction. For example, Elevator B uses the new slip registration in 1893. Direct scene assets link to their placement sidecars. A scene limits placements to that scene. An empty list records no match in these layers. It cannot prove that a building was absent. An `eligible` flag still refers only to the phase and its mesh. A lifetime or a later sighting can outlast the modelled exterior.

For July 1893 downtown, the join identifies four selected assets, 135 borrowed exteriors, and three reconstructions with named continuity (Sears–Meeker, St Mary’s in the former Plymouth church and Central Elevator B). A borrowed exterior may supply only geometry. The join lists 53 suppressed fallbacks on the corresponding placements, matching exact IDs or plain Prairie house numbers as the renderer does on a successful load. Four address-only shells and six [earlier frontages](RESEARCH/worlds-fairs/1893/PRAIRIE-EARLIER-FRONTS.md) retain separate July IDs outside this join. The ten unresolved [1871 records](RESEARCH/worlds-fairs/1893/downtown/FIRE-SITES.md) retain individual review notes for July 1. The [Sixteenth Street groups](RESEARCH/worlds-fairs/1893/downtown/SIXTEENTH.md) remain plan evidence in the separate context query.
