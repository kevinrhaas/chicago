# Exterior stairs in the 1933 island and south exhibits

The tread plans and heights come from the drawn surfaces in both detail settings. The registered building outlines and heights stay on the map. Where a traced area includes both stair and terrace, the walker meets the terrace edges and the walls enclosing the upper room. There is no access through those walls.

- At the Maya Temple the twenty treads climb the full twelve feet of the Sanborn terrace. Each of eight lanes between rails opens to the terrace. The guide on printed p. 62 informs the stair profile and rail design. Tread depth varies across the traced flight.
- At the Chinese Lama Temple, also called the Bendix Temple of Jehol, four seven-tread approaches climb the four-foot pedestal. The reconstructed inner wall sits farther under the upper eaves to leave walking room behind the 28 columns, even on the narrow side of the irregular trace. The wall setback and stair geometry are estimates. See [Temples](TEMPLES.md).
- At the House of Tomorrow the exterior stair in the guide view on printed p. 72 leads onto the roof of the adjoining hangar. Both detail settings use sixteen treads, including their projecting nosings. The return lies three centimetres lower than the hangar. The exact stair layout is uncertain. The stair gives no access to the closed upper floor.
- At the Dairy exhibit the last of sixteen steps includes the door landing. The south construction view in the pre-exposition book on printed p. 47 informs the flight. The dimensions are estimates.
- The Italian and Swedish pavilions and Home Planning Hall retain their modeled exterior stairs. The visitor passes between the two Swedish canopy posts on the third tread and between the entrance piers at Home Planning Hall. The Czechoslovak Pavilion has no modeled exterior flight.
- The [Florida Tropical House](MODEL-HOMES.md) has two low thresholds. Visitors can walk across the sheltered entrance and the tiled loggia up to the glass walls.

Run `node tools/test_island_stairs_1933.mjs` to check the two detail settings. The tests compare each walk surface to the rendered mesh and trace all 97 treads and both Florida thresholds on foot, including each lane at the Maya Temple, a circuit of the Jehol veranda and a return trip to the hangar roof. The tests also check the tall edges and the preservation of the map outlines.
