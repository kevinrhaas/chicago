# Bridge tenders’ houses in 1871

T-4388 extends the reconstruction of the existing landing houses in
`bridges.glb`. Their dimensions and placement are the city model’s.

## Reading the photograph

[John Carbutt, no. 188, Chicago River from Rush Street Bridge](https://www.artic.edu/artworks/198675),
Art Institute of Chicago, Gift of Harold Allen. The [source record](../../../data/sources/aic_198675_carbutt_river_from_rush_street_bridge.json)
explains the pre-fire date attributed to this view. The museum gives
a broader date. See the lower right corner of each half of the stereograph.

The second image reveals horizontal courses on the light side of the
little building. Its window has light dividers across dark glass. The
near gable is much darker, with a pale horizontal patch below the verge,
and the roof projects past both walls. These features guide the boards,
sash, blank plaque and dark edge trim. No inscription is legible here.

## What is conjectural

The photograph gives a model for the other landings. Individual houses,
the colors, width of each board, number of panes and interpretation of
the pale patch are reconstructed. The door with its upper light and the
gate on the footway side are conjectural. The existing rail continues
through the closed gate. Both are scenery, with no change to walking,
navigation or the swing span.

## Checks

`node --test tools/test_photo_bridge_houses_1871.mjs` compares each of the
22 placements with both ridge ends and all four upper wall corners of
the original building, and locates the street entrance against the
corresponding bridge deck. Trim uses one shared shape. Only houses in
the viewing frustum enter the instance buffer.

In the July walk look west at the river-facing sash from east 1055,
north 254, yaw 256°, pitch −4°, altitude 3.2 m. For the street side
look east from 1042.5, 251, yaw 77°, pitch −5°. For the gable and its
relation to the landing use 1056, 247, yaw 305°, pitch −17°, altitude 5.5 m.
