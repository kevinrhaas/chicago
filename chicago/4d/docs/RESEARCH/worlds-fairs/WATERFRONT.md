# At the water’s edge on July 1

## What to compare

* **1893.** Cross the [Electricity bridge](1893/CANAL-CROSSINGS.md) and inspect the lamps and the return of the stone rail. On the way to the [Marine Café](1893/island-crossings.md), look through the ironwork toward the water. At the Horticulture landing, follow the mooring line to the [boat](1893/BOAT-DETAIL.md) and look for the opening in the seating. The plank represents boarding. Walking ends on the float.
* **1893 lakefront.** Follow the [Casino walk](1893/WATERFRONT-WALKS.md) to the [Great Landing Pier](1893/LANDING-PIER.md). Look back across the wire screens and seats to the ticket booths. The moving sidewalk is stationary. The July opening records leave operation on the first day of the month uncertain.
* **1933.** Compare the three [lagoon bridges](1933/BRIDGE-DETAIL.md) at deck level. Look along the rail, underneath the lamp heads and into the recessed displays by the Venetian Bridge. At the North Entrance, compare the [launch and float](1933/WATER-TRANSPORT.md) with Admiral Byrd’s exhibition ship, *City of New York*, farther south. The guide gives the shuttle stops. The arrangement of the vessels and the appearance of the dock fittings are reconstructions.

## Hull reflections

The water shader uses the view direction and the existing wave normals to darken the reflected shape of the hull and canopy. A gap separates them. A moving launch carries this shape with it. The estimate covers up to four nearby small craft and fades with distance. It omits details such as spars, rigging and passengers. Ultra retains its screen-space reflections. The large ships and the full skyline are outside this approximation.

## Repeat the inspection

From `chicago/4d`, run `node tools/test_fair_hull_reflections.cjs` with Chromium. The test draws the water with and without each subject at the same pose in both detail settings. It checks that hiding the subject removes its reflection and that a moving launch clears its old position.

After publishing locally, serve the repository’s `site/` directory on port 8000. Run these checks with Playwright and Chromium.

```sh
for size in mobile desktop; do
  SMOKE_VIEWPORT=$size FAIR_SHOTS=/tmp/fair-views \
    node tools/test_fair_waterfront_views.cjs http://localhost:8000/4d/ --published
done
```

The ten poses check eye height, support on the intended deck, subject visibility and browser errors. Inspect the saved views against the photographs linked above. A visibility check alone cannot establish a photographic match.
