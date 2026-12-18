# Street-level detail at the two expositions

## What changed

At both fairs, look along a row of windows at an angle. The wall now turns into the opening, with glass and doors behind the face. Light detail retains the recess. Full adds projecting sills, frames, transoms, handles and fanlights where the shared style calls for them. These details apply to shared parts of 159 district records at Jackson Park and 52 in the Century of Progress grounds. A record can include several parts and a separately drawn principal façade. Its surveyed footprint and visitor boundaries stay in place.

* In 1893 compare the pale staff, shaded timber and glazed roofs with [the exhibition halls](1893/ELEVATIONS.md) and [Official Views](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm), especially plate 43 for the Horticultural Building. Follow the grain at Ho-o-den. The arched bay is an interpretation of a shared style. Its dimensions and hardware are estimates.
* In 1933 use the [guide views](1933/PHOTOS.md) of the Dairy Exhibit, Swedish Pavilion, Hall of Science and Florida Tropical House. Compare sash shadows, painted panels, metal frames and the diffuse glass blocks at Owens-Illinois. Highlights and interior darkness are shading cues. Neither room layouts nor mirror images of specific exhibits can be recovered from them.
* [Court surfaces](1893/COURT-SURFACES.md), Official Views plates 26 and 28 and the two 1933 Midway views guide the surface treatment. Walk off the edge of a paved section and look back. The exposed lip returns to grade and darkens towards the soil. Internal joins stay open across connecting walks. The path top, already 82 mm above grade, stays put. The modeled return extends 23 mm below grade to hide cracks. Joint widths, slight dirt and the faint wheel paths on 1933 drives are estimates for a new fair in use. A grate, step or drain at a specific location still needs evidence.

## Repeatable checks

From the 4D source directory, run the following checks on the combined scene.

```sh
node tools/test_fair_openings.mjs
node tools/test_fair_finishes_webgl.cjs
node tools/test_fair_materials_1933.cjs
node tools/test_fair_paving.mjs
node tools/test_fair_districts.mjs
node tools/test_fair_reach.mjs
```

For the published arrival check, run `bash tools/publish.sh`, serve `../../site` on port 8000, then use Playwright and Chromium in another terminal. Set `PW_EXECUTABLE` if using system Chromium. Set `FAIR_SHOTS` to an existing directory to retain the first frame.

```sh
SMOKE_VIEWPORT=mobile node tools/test_fair_arrivals.cjs http://localhost:8000/4d/ --published
SMOKE_VIEWPORT=desktop node tools/test_fair_arrivals.cjs http://localhost:8000/4d/ --published
```

Jump from Northerly Island to Burnham Park, from Woodlawn to the Grand Basin and across the 1893 downtown scene. The three fair scenes skip the town-only arrival captions and loose documents that otherwise produced missing-file responses. The test checks for failed local GET requests and compares the first two draws without advancing time, then checks the terrain, tree selection and fine water grid at spawn and every anchor in both directions. A changed patch of water after a jump can indicate stale geometry. An unresolved shoreline discrepancy at the same coordinates after settling requires a different check against the original shore tracing.

See also [photo controls](PHOTO-CHECKS.md) and [date evidence](JULY-FIRST.md). People and the individual era construction projects are outside this pass.


At the Grand Basin west bank, the east-facing camera at E 4800 lies on a grid line shared by ground and water. SwiftShader drew a flat triangle over the path and a second patch on the water in isolation. The defect persisted over repeated frames but vanished with a millimetre of movement. The fair ground and water shaders now keep the projection divisor finite at the eye plane. The published check repeats the same east-facing view 1 mm away and rejects a change in 3% or more of the pixels above a 20-level channel difference.
