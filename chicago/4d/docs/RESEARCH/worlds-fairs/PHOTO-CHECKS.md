# Comparing the two fairs to their original views

T-4228 covers the photographs and prints linked to the fair exhibits in Inspect. These checks do not certify an architectural match or establish that an installation operated on July 1. The 1933 catalogue includes some 1933–34 views. Preserve that uncertainty.

| Fair | Inspect sites | Sites with plates | Sites with multiple plates | Distinct plates | Walking positions |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1893 | 207 | 34 | 2 | 33 | 16 |
| 1933 | 123 | 44 | 18 | 53 | 36 |

The 1933 total includes the three lagoon bridges. The 77 site links reuse some originals. For example, Travel and Transport includes Newberry 2768, whose primary subject is the railway exhibit. Prairie Avenue houses have separate [reference views](../../../data/reference_views/README.md) and remain under their own image gate. An empty list of plates means none linked in this catalogue. It says nothing about holdings elsewhere.

## Run a comparison

From the Chicago 4D source root, with the image library available, run the following commands.

```sh
python3 tools/compile_pictures.py
node tools/check_fair_photos.mjs --json > /tmp/fair-cameras.json
python3 -m http.server 8113 --bind 127.0.0.1
```

Open [Anthropology](http://127.0.0.1:8113/tools/fair_photo_review.html?year=1893&view=anthropology/fair-1893-anthropology) or [Adler](http://127.0.0.1:8113/tools/fair_photo_review.html?year=1933&view=adler_planetarium/guide-adler-planetarium). The [review tool](../../../tools/fair_photo_review.html) loads the retained copy from the project image store and renders the district, terrain and neighbouring geometry from source in neutral light. Each entry links the credit to its catalogue. It omits the walkthrough’s people, atmosphere and time of day. Keep the 1933 guide’s monochrome shading separate from evidence of colour.

* **1893** uses the [survey controls](../../../data/traces/fairgrounds/1893/sightlines.json), including the off-centre crop and roll. The Stock Pavilion is a drawing. Its perspective fit is only a projection aid. The ten additional [national pavilion plates](../../../data/traces/fairgrounds/1893/photos.json) include six estimated positions. Open the primary subject for a shared view. Spain shares Germany’s plate and the view of Sweden also includes Haiti and New South Wales.
* **1933** uses the [estimated positions and vertical fields of view](../../../data/traces/fairgrounds/1933/photos.json) at the display copy’s aspect ratio. The 17 plates without a pose have a directional site overview. Overlay is disabled for these views.
* Move the overlay slider to compare edges. Select Walking position to test the published visitor view at 1.65 m and 65° vertical field of view. The actual screen aspect and visitor height can vary.
* Under Comparison notes, record visible differences for each plate. Use another view to resolve blocked or cropped elements. Record uncertainty where the source cannot answer a question. Download notes before reloading or changing years. The tool keeps entries in page memory and never alters a match verdict.

## Reproduce a camera discrepancy

The [check](../../../tools/check_fair_photos.mjs) joins each plate back to its sites and reprojects all 444 survey points. It verifies the recorded residuals at their hundredth-pixel precision. RMS describes how a camera fits its control points. It cannot establish whether the rendered windows or roof are right.

For all 52 walking positions it checks dry ground, excludes solid footprints, then samples the visitor’s field of view for a hit on the primary subject using the same building picker as Inspect. This catches a camera inside a one-sided wall even when a ray can see out. The rays sample pickable geometry and cannot rule out every foreground obstruction. The JSON separates the original fit from the walking position and includes sites without linked plates.

| 1893 source view | Occupied footprint in the survey projection | Visitor treatment |
| --- | --- | --- |
| Agriculture | Manufactures and Liberal Arts, part 1 | Gallery only |
| Cairo | Ferris Wheel, part 3 | Gallery only |
| Cairo minaret | Midway 39, part 1 | Gallery only |
| Goodyear 2160, Anthropology | French Colonies, part 1 | Nearby entrance terrace |

Goodyear’s fit lies at E 5403.65, N −12392.21. Walking moves 2.6 m to E 5404.0, N −12394.8 with the original crop direction. The visitor caption discloses the offset. The plate still shows foreground utility poles and a dark planting strip missing from the simulated view. The fit alone cannot decide which building outline or camera registration to change.

The second Libbey plate stays in the gallery. Its centre lies outside the tested solid polygons. That result cannot clear a sightline through a neighbouring facade. Machinery, Mines, Transportation, Fine Arts and Japan have camera centres over water. See the [1893 photograph register](1893/EXHIBIT-PHOTOS.md) for the remaining gallery decisions.

## Foreground obstructions

Open [the visual review](VISUAL-REVIEW.md) alongside the selector. In a survey projection, **Cut away foreground** moves the near clipping plane to four fifths of the depth of the nearest measured point. The caption reports the clipped distance. The camera stays fixed. This diagnostic can also cut through a projecting part of the subject, so turn it off when evaluating occlusion, ground and surrounding context. Selecting another photograph resets it. Walking views keep the entire foreground.
