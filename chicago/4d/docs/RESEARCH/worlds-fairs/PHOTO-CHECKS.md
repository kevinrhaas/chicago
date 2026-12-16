# Comparing the two fairs to their original views

T-4228 covers the photographs and prints linked to the fair exhibits in Inspect. These checks do not certify an architectural match or establish that an installation operated on July 1. The 1933 catalogue includes some 1933–34 views. Preserve that uncertainty.

| Fair | Inspect sites | Sites with plates | Sites with multiple plates | Distinct plates | Walking positions |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1893 | 211 | 38 | 4 | 39 | 23 |
| 1933 | 136 | 44 | 18 | 53 | 36 |

The 1933 total includes the three lagoon bridges. There are 42 gallery links in 1893 and 77 in 1933 because some sites share an original. For example, Travel and Transport includes Newberry 2768, whose primary subject is the railway exhibit. Prairie Avenue houses have separate [reference views](../../../data/reference_views/README.md) and remain under their own image gate. An empty list of plates means none linked in this catalogue. It says nothing about holdings elsewhere.

The [site register](FAIR-REFERENCE-REGISTER.md) also lists 185 external references for 1893 and 95 for 1933. These include links from several sites to the same photograph or book page. In Inspect, open **Photos** and expand the list of pictures kept elsewhere. These links leave the original gallery order and walking destinations intact.

The register has 108 sites with a visual reference in 1893 and 79 in 1933. The remaining 103 and 57 sites have no linked view in this inventory. Search by name or site ID, filter by reference type and turn the overview to inspect any of the four sides. The **No linked view** filter includes model geometry without a comparison image.

## Reading the dates

The [state and territorial photographs](https://archive.org/details/sheppsworldsfair00shep_0) include a separate exterior for each of the 36 state and territorial entries and the Illinois Building. Shepp page numbers refer to the printed pages. The 1933 [Official View Book](https://archive.org/details/officialviewbook00cent) links use Internet Archive scan numbers. Its color illustrations help locate openings and roof edges. They give only approximate color evidence.

The July 10 Cold Storage fire photographs record surviving portions of the arcade and cupola. The July 1 model keeps the hall intact. The Forestry color plate appeared in 1894. The Keystone-Mast pageant stereograph carries a 1930–1940 catalogue range. The comparison tool shows these source years separately from the scene year.

The [entrance studies](HANDOVER.md#six-fair-entrances-from-the-public-walks) use Shepp’s printed page numbers for the Court of Honor, Wooded Island, foreign pavilions and Midway. For Hall of Science, UIC 1131 and 1133 predate opening day by more than a year. They show the shape of the parapet and fins. The Newberry Horticulture card names the 1933 fair but gives no exposure date. Check the photograph before using the signs or planting shown in the two illustrated views.

## Run a comparison

From the Chicago 4D source root, with the image library available, run the following commands.

```sh
python3 tools/compile_pictures.py
node tools/check_fair_photos.mjs --json > /tmp/fair-cameras.json
node tools/fair_reference_report.mjs < /tmp/fair-cameras.json > docs/RESEARCH/worlds-fairs/FAIR-REFERENCE-REGISTER.md
python3 -m http.server 8113 --bind 127.0.0.1
```

Open [Anthropology](http://127.0.0.1:8113/tools/fair_photo_review.html?year=1893&view=anthropology/fair-1893-anthropology) or [Adler](http://127.0.0.1:8113/tools/fair_photo_review.html?year=1933&view=adler_planetarium/guide-adler-planetarium). The [review tool](../../../tools/fair_photo_review.html) loads the retained copy from the project image store and renders the district, terrain and neighbouring geometry from source in neutral light. Each entry links the credit to its catalogue. It omits the walkthrough’s people, atmosphere and time of day. Keep the 1933 guide’s monochrome shading separate from evidence of colour.

* **1893** uses the [survey controls](../../../data/traces/fairgrounds/1893/sightlines.json), including the off-centre crop and roll. The additional [monument and pavilion views](../../../data/traces/fairgrounds/1893/photos.json) include estimated walking positions. Each shared plate offers a walking destination only on the primary exhibit. The Stock Pavilion is a drawing. Its perspective fit is only a projection aid.
* **1933** uses the [estimated positions and vertical fields of view](../../../data/traces/fairgrounds/1933/photos.json) at the display copy’s aspect ratio. The 17 plates without a pose have a directional site overview. Overlay is disabled for these views.
* Move the overlay slider to compare edges. Select Walking position to test the published visitor view at 1.65 m and 65° vertical field of view. The actual screen aspect and visitor height can vary.
* Under **Comparison notes**, record observations and a status for this site and view. Choose **Verified** only for measured features supported by the cited evidence, **Partially verified** for a mix, **Reconstructed** for inferred work or **Unresolved** where sources disagree. Untouched views stay **Unreviewed**. The browser saves notes on this device when storage is available. Download the JSON to keep a portable copy. Review notes do not change official match records.

## Reproduce a camera discrepancy

The [check](../../../tools/check_fair_photos.mjs) joins each plate back to its sites and reprojects all 444 survey points. It verifies the recorded residuals at their hundredth-pixel precision. RMS describes how a camera fits its control points. It cannot establish whether the rendered windows or roof are right.

For all 59 walking positions it checks dry ground, excludes solid footprints, then samples the visitor’s field of view for a hit on the primary subject using the same building picker as Inspect. This catches a camera inside a one-sided wall even when a ray can see out. The rays sample pickable geometry and cannot rule out every foreground obstruction. The JSON separates the original fit from the walking position and includes sites without linked plates.

| 1893 source view | Occupied footprint in the survey projection | Visitor treatment |
| --- | --- | --- |
| Agriculture | Manufactures and Liberal Arts, part 1 | Gallery only |
| Cairo | Ferris Wheel, part 3 | Compare views, 22 m closer |
| Cairo minaret | Midway 39, part 1 | Compare views, 10 m closer |
| Goodyear 2160, Anthropology | French Colonies, part 1 | Compare views, 6 m closer |

Goodyear’s fit lies at E 5403.65, N −12392.21. Walking moves 6 m along the centre ray to E 5409.62, N −12391.54. The visitor caption discloses the offset. The plate still shows foreground utility poles and a dark planting strip missing from the simulated view. The fit alone cannot decide which building outline or camera registration to change.

The second Libbey camera lies outside the tested solid polygons. The neighbouring glass works still block its view. The visitor moves 29 m along the centre ray to clear the obstruction. Machinery, Mines, Transportation, Fine Arts and Japan have camera centres over water. See the [1893 photograph register](1893/EXHIBIT-PHOTOS.md) for the remaining gallery decisions.

## Foreground obstructions

Open [the visual review](VISUAL-REVIEW.md) alongside the selector. In a survey projection, **Cut away foreground** moves the near clipping plane to four fifths of the depth of the nearest measured point. The caption reports the clipped distance. The camera stays fixed. This diagnostic can also cut through a projecting part of the subject, so turn it off when evaluating occlusion, ground and surrounding context. Selecting another photograph resets it. Walking views keep the entire foreground.
