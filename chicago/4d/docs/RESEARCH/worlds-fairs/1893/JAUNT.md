# 1893 fairgrounds Jaunt

The route uses the July 1, 1893 Jackson Park scene. It begins at the Ferris Wheel’s site and ends at the shop row by 57th Street. It uses five existing ground anchors, including the elevated station approach used by the Congress Street jump, and adds five dry viewing positions. The Ferris Wheel, station, halls, Water Gate, piers and the island’s buildings appear in the story as historic sites. The route now includes modeled exhibition buildings, the Ferris Wheel, the Peristyle and paved paths. See the [district inventory](../INVENTORY.md) for coverage and uncertainties.

## Position readings

The Union News map uses its original 5949 × 4338 image and the Raymond & Whitcomb map uses its 3795 × 2616 Zoomify image. The two maps share the project datum through their separate registrations. The coordinate pairs below are project-local east and north metres. Picked positions and directions are measured choices for a view. The period maps’ fit residuals and shoreline differences are given in the terrain research notes. [Map images and registration](terrain/README.md).

| Scene anchor | Position and bearing | Read from the maps and modeled ground |
| --- | --- | --- |
| Ferris Wheel site | 3230.50, −11104.39 at 270° | Union News exhibit 15 at approximately pixel [1390, 1492] and Raymond FERRIS at [969, 945] project 7.24 m apart. The visitor stands east of both readings along the Midway spine and looks west. A half-metre shift east keeps the observation point off a terrain mesh boundary that obscured the paving in software rendering. |
| Water Gate site | 5236.98, −11883.27 at 17° | Union News south bank [4805, 2831], looking toward the mapped opening near [4833, 2742]. Drawing 489 and Jackson’s photograph show the Peristyle over the Water Gate. |
| North Inlet bank | 4938.03, −10930.60 at 165° | Union News north bank [4310, 1215], facing the water gap near [4330, 1290]. The Raymond map labels the north Steamer Pier. Union News labels the Naval Pier south of the inlet. |
| North Pond and Fine Arts | 4544.81, −10899.62 at 345° | Union News south bank [3650, 1158], facing the Art Galleries near [3567, 843]. The registered Raymond map and the independent Palace portico control support this direction. |
| 57th Street shops | 4182.00, −10602.00 at 236° | The Stony Island road strip approaches the 57th Street corner. The view faces the 13 timber storefronts to the southwest from the road side of their modeled footprints. |

The Woodlawn crossing and the Stony Island gate anchor belong to the Midway, about two streets south of the route’s final stop. The elevated approach by the Transportation Annex shows the terminal site used by the Alley Elevated. The Illinois Central ran to other stops. The Rand McNally guide treats them separately on the same page. [Period rail directions, printed p. 45](https://libsysdigi.library.illinois.edu/oca/Books2007-09/randmcnallycosbi00lawr/randmcnallycosbi00lawr.pdf#page=57). [Registered rail and street traces](CONTEXT.md).

Olmsted’s August 1893 report gives a first-hand account of the formal court, the landing pier and the island’s planting and Japanese display. The building and water positions can also be compared against the fair plans and period photograph. The shop range is read from the 1895 sheet and tied to the fair by the later Historic American Buildings Survey. The shop model uses the mapped outlines and a representative height. [Olmsted report, pp. 674–677](https://rotunda.upress.virginia.edu/founders/default.xqy?keys=OLMS-print-01-09-02-0012-0011&printable=yes) · [Department of Works Drawing 489](https://www.chipublib.org/blogs/post/happy-birthday-frederick-law-olmsted/) · [1893 Water Gate photograph](https://commons.wikimedia.org/wiki/File:Water_Gate_and_Peristyle,_from_Grand_Basin,_William_Henry_Jackson,_1893.jpg) · [Storefront evidence](STONY-ISLAND-MASSING.md).

## Checks

From `chicago/4d`, run the canonical checks after generating the Jaunt, anchor reading, liberties and source use.

```sh
python3 tools/compile_jaunts.py --scene 1893 --check
node tools/measure_anchors.mjs --scene 1893 --gate
node tools/play_jaunt.mjs --all --scene 1893
python3 tools/jaunt_reading_level.py --check
python3 tools/audit_jaunt_refusals.py
python3 tools/compile_liberties.py --check
python3 tools/compile_source_use.py --check
```

The route uses fly and instant travel. The fly route crosses the lagoon to reach Wooded Island and continues past the North Inlet, then lands at ground level. The landing checks describe each viewpoint and its clearance from water. The browser check verifies the approach and travel between stops.
