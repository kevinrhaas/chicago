# T-4019: dry-land access routes on the 1871 riverfront

The route data describe this reconstruction, not surveyed 1871 footpaths.
[Mitchell's 1870 Chicago map](https://commons.wikimedia.org/wiki/File:1870_Chicago_map_by_Mitchell.jpg)
supports the river and street relationships. The
[Chicago Board of Public Works' 1871 report](https://archive.org/details/annualreportboa06workgoog)
supports the contemporary public-works context. Neither gives the waypoints
of pedestrian approaches beside the modeled warehouses and grain elevators.
No new dock, entrance, property boundary, or public access is asserted.

On published dev `cdb53f408`, the existing walker reached 514 of 529 nominal
quay endpoints on a 390 × 780 Chromium viewport. Thirteen blocked paths use
centerlines that conflict with modeled grain elevators; the other two meet the
solid boundaries of modeled industrial buildings. The original report counted
540 quays in `e485fe1656`. Comparing the raw inventories, 493 quay records are
byte-equivalent as JSON values; 47 older IDs are not in current dev and 36 current
IDs are not in the earlier artifact. This change preserves all 529 current quays
and 22 bridges and neither restores nor removes any earlier geometry.

Each revised route was walked from dry land outside the deck polygons, with
ordinary horizontal movement and the standard capsule, ending on the same quay
at 3.32 m. Approaches follow the existing openings beside buildings. When a
declared endpoint is in a solid footprint, the replacement is on an open part
of that same deck, not inside or on the other side of a structure. The original
waypoints guard against applying a revision to a changed deck. The route planner
can prefer the revised approaches but the capsule, collision, terrain, floor
geometry and 0.6 m endpoint tolerance still govern acceptance.
