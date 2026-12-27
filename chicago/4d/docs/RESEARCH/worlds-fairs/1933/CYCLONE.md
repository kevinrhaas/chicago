# The Cyclone on the 1933 Midway

Choose **Cyclone Coaster entrance** under **Go to**. The boarding point is at the foot of the two wooden treads. Walk up to the platform or use **Interact** from the entrance. The left front seat in the middle car overlooks the cars climbing ahead. The train comes back to this platform, where the visitor can step off. Waiting for a train advances only this attraction.

## The evidence

* The [official guide](https://archive.org/details/officialguideboo00centu) lists Cyclone Amusements on p. 185. The Midway walk on p. 218 names the Cyclone Coaster separately from Flying Turns.
* [Sanborn sheet 3](https://www.loc.gov/resource/g4104cm.g017901933/?sp=3), approximately pixels 1660–1935 by 5840–6445 in the 6,342 × 7,605 scan, shows the long folded course beside Old Heidelberg. The note reads “Steel Supports Wood Tracks” and gives heights of 1 to 60 feet. The sheet is dated April and explicitly marks this ride “From Plans.”
* In the [Koss panorama](https://www.loc.gov/pictures/item/2007663371/), enlarge the area between the Belgian Village tower and the Pantheon, around x 15,660–16,400 and y 1,740–1,975 in the 19,742 × 3,018 JPEG. A pale pair of rails rises on an open frame. The lift on the left, the lower turn to the right, intervening dips and horizontal canopy guided the silhouette. The dark arch appears to read **SAFETY COASTER**. That reading and the assignment of this structure to the Cyclone are provisional. The panorama establishes a 1933 configuration and carries no precise exposure date.

## Set on the photograph (T-4661)

The course now follows the panorama. Each hill and turn stands on the line of sight to the place where the photograph shows it, through the camera solved in [SOUTH-MIDWAY.md](SOUTH-MIDWAY.md). The train leaves a platform across the Midway end, climbs the north side to about 18.2 m, drops round the turn by the lake, runs back along the south side and rises to about 14.8 m round a wide loop over the Midway. It then weaves through the plan's inner ovals. The lettered arch stands inside the high turn and faces the city. The local origin is E 2115.93, N −4117.57. The three paragraphs below describe the earlier layout where they give its offset from the plan.

## What was inferred

The model follows the long axis from sheet 3, using its registered pixels (1815, 6386) and (1767, 5900). The parcel would put a row of supports in the lagoon walk. Moving the centreline 10.46 m toward Old Heidelberg keeps the existing promenade open. The high turn spans the lakeside walk. Its supports stand beyond the path edges. This offset is a deliberate compromise in placement, well beyond the registration error. A close aerial photograph of the completed Midway could resolve the precise orientation and location.

The 18.28 m high turn follows the plan height. The station, intermediate heights, order of crossings, bank angles, bracing pattern, cream and red paint, raised station letters and car design are reconstructions. The number of cars and estimated running time use the same five-car simulation as [Flying Turns](TURNS-SERVICE.md). The available evidence does not give a Cyclone train specification, dispatch interval or a log of operation on July 1. The simulation illustrates a possible trip during the first season.

## Checks

Run `node tools/test_cyclone_1933.mjs` from `chicago/4d`. It checks both detail settings against the terrain, mapped walkway widths, district footprints and photograph positions. The walker climbs the two treads onto the platform and returns to the entrance. The transit test boards, holds, completes a circuit, exits and waits for another train. At 50 ms intervals it measures the passenger eye and the sides of the moving body against the rendered steelwork, looks for jumps in heading and verifies the seat stays attached. The modeled trip takes about 58 seconds after a 12 second stop.
