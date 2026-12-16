# The working river and the neighborhoods behind it

T-4388 · L-1871-river-and-streets

## Two views from Rush Street

In [Carbutt no. 188](../../../data/sources/aic_198675_carbutt_river_from_rush_street_bridge.json),
the [photograph](https://www.artic.edu/artworks/198675) shows a small board
house against the bridge railing. Look beyond the masts on the right for
the long, low roof with its ends rising above the roofline. In the
[Whitefield lithograph](https://www.loc.gov/item/93506173/) the closest
brick building at lower right has a strong vertical division between
successive stacks of windows. Its low roof sits behind the edge walls.
The [catalogue note](../../../data/sources/loc_pga_08309_whitefield_rush_street_bridge_1861.json)
dates this view to 1861. An artist’s rendering ten years before the fire
has limited authority for any one 1871 facade.

The two widths each of the brick works and warehouse use those cues.
A pier separates the bays at the loading front. A shallow projecting
sill sits under each upper loading door, centered beneath the existing
hoist. Both levels of detail carry the higher end walls. Their 0.51 m
rise above the coping, the brick strips, sill projections and finishes
are model choices. No name or specific occupant follows from this work.
The original building footprints, doors, hoists and storeys stay in place.

## Which way the wharf faces

The deck polygons wind consistently. The recorded land edge is the first
pair of vertices on 268 sections and the last pair on 306. Using the last
pair as the river throughout had put gear on the inland edge of the latter
group. The renderer and generator now use the opposite edge from the land.
The 405 warehouses and sheds beside the quays present their loading fronts
to the river. No building or yard had to be moved.

On the 569 sections long enough for work, the mooring and gangplank spots
stand 0.55 and 1.2 m back from the water edge. The 183 derricks stand 2.2 m
back with their booms toward the river. Cargo and work positions share the
new frame. All these distances are estimates. Sloping banks determine
how low a brace can be fixed between neighboring piles.

## Related readings

- [Open piles, cribs and bracing](QUAYS.md)
- [Bridge tenders’ houses](BRIDGE-HOUSES.md)
- [Wooden shopfronts](FRAME-SHOPS.md)
- [Yard entrances and fences](FENCES.md)
- [Rear cottages and sheds](SHEDS.md)
- [Lincoln, Jefferson and Union parks](GROUNDS.md)

## Inspect the result

In the July 1871 scene at 09:15, look from local east 58, north −28
towards 161° for the brick loading fronts. At 240, 59 look towards 10°
over the water at the north-bank derrick. At 381, 42 look south-southeast
at the transition from cribbing to open piles. The other notes give
walks to the individual features.

Run `python3 tools/test_photo_works_1871.py` to inspect the delivered
mesh vertices for both roof outlines, pier clearance and hoist alignment.
`python3 tools/test_photo_wharves_1871.py` compares the generated
working positions with the mapped banks on both sides of the river.
