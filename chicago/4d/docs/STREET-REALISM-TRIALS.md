# Three street studies

The [Full detail rollout](STREET-ROLLOUT.md) enables these effects on eligible computers. Reproduce at the same hour, view, weather, animation progress and detail. No upstream code, motion clips, photos or new recordings are included.

| Ticket | Switch | First comparison |
| --- | --- | --- |
| T-4691 | `?momentum=1` | Follow an unladen walker from the side at a stop, turn and restart. Watch shoulders, collar and feet. Repeat with a tool carrier as a control. |
| T-4692 | `?paneRefl=1` | In 1904, use full detail and dark panes. Walk sideways across the Glessner front in daylight. Watch the opposite roofs move in the glass. Toggle confidence view, then set night. |
| T-4693 | `?pierFlow=1` | In full-detail 1871 look down across Clark Street bridge’s pivot. Watch several four-second cycles. Compare water well outside the crossing and the route of a tug. |

## Method and liberties

- **T-4691** borrows the outgoing-pose principle of [Motion-Matching](https://github.com/orangeduck/Motion-Matching/blob/main/controller.cpp#L333). For a free walker, a change of mode seeds a decaying angular offset from the last two chest samples. Only yaw relative to the actor is treated. A bend has separate entry and exit thresholds. Decay and limits are authored. Gait retains control of the feet. A grip, load, held pose or task clears the offset.
- **T-4692** adapts [local environment projection](https://doc.babylonjs.com/features/featuresDeepDive/materials/using/reflectionTexture) to one plane across Prairie Avenue. A 256 × 96 RGBA8 map (96 KiB) stores the nearest face’s color and depth from loaded static structure meshes. A temporary 96 KiB depth buffer is used during construction. A second projection approximates setbacks. Colors and blending are reconstructed. People, trees, fine texture and moving shadows are absent. Structures hidden in the map cannot emerge at oblique angles. The window bounds follow the [1904 landing and lot](../data/scenes/1904.json). The projection is fixed at construction. Exclude changes of building version during comparisons.
- **T-4693** uses an analytic current field in place of a baked [Waterways](https://github.com/Arnklit/Waterways) map. The center and deck axis follow the Clark crossing in the city bridge and walk deck records. The five-metre radius, 0.36 m/s eastward drift and phase are illustrative. They make no claim about flow direction on the historical date. The stream splits around a round obstruction. Two staggered samples hide phase resets. The added slope fades out by 21 m, independent of vessel tracks, wind and shore geometry. It drops out in light detail and confidence view.

## Reproduction

From `chicago/4d` run `node tools/test_street_realism.mjs`. At 30, 60 and 120 Hz the largest one-frame chest turn during a stop fell from 0.895°, 0.899° and 0.900° to 0.225°, 0.116° and 0.092° respectively on the test rig. Foot orientations matched within 0.000001 radians. This measures the response to a synthetic stop. It does not establish a preference for the new motion.

Serve this directory over HTTP. Open `tools/street_realism_study.html?study=glass&paneRefl=1` and `tools/street_realism_study.html?study=river&pierFlow=1`. Repeat each with its switch set to zero. Vary `shift` in metres for glass and `time` in seconds for water. Both pages run the renderer shader patches on synthetic geometry with fixed lighting.

At 800 × 450 in Chromium SwiftShader, the glass fixture held 7 calls and 84 triangles, the river 2 calls and 162 triangles. The original frame returned exactly after each comparison. Still to verify are a live Clark crossing, Glessner frontage, carried parcel, loading cost and phone performance.
