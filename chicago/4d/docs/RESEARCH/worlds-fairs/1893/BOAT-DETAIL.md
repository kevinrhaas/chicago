# Inland craft and boarding places on July 1, 1893

T-4283 revises seven electric launches, seven gondolas, the Japanese boat and the two west-bank landings. The [inland register](WATER-TRANSPORT.md) supplies ten of the boats. The [pier study](LANDING-PIER.md) places the other five. The separate two-sail Venetian boat and lake steamer retain their own designs.

## What the photographs show

* In [Official Views, plate 52](https://www.gutenberg.org/files/22847/22847-h/images/052.jpg) the foreground gondola has a dark, very narrow hull with a contrasting line along the rail. Both ends sweep upward. Oars extend from opposite sides, one ahead of the shelter and the other behind it. The pale shelter has three cutouts and dark edging along the side, with a broad opening at the end. [Plate 43](https://www.gutenberg.org/files/22847/22847-h/images/043.jpg) supplies another view near Horticulture. The model uses the photographs for the raised profile, oar rests, blades and shaped valances. The profile of the prow iron, oar angles and seat arrangement are estimates.
* The nearest launch in [plate 67](https://www.gutenberg.org/files/22847/22847-h/images/067.jpg) has a long passenger cover with rounded ends, an edge of short scallops and regularly spaced supports. [Flinn, p. 169](https://archive.org/details/officialguidetow00flin/page/169/mode/2up) distinguishes local, express and steam launches. The plate alone does not establish propulsion. Only the shelter proportions and trim inform the electric launch design. The raised equipment visible on that roof is omitted. The two shorter boats retain the hull lengths from the pier study.
* [Plate 51](https://www.gutenberg.org/files/22847/22847-h/images/051.jpg) shows the Japanese boat broadside, with a carved head, pale wavy decoration along the side, low rails, longitudinal seating and a striped, scalloped cover. The reconstruction follows the narrowing gunwales with the posts and leaves a gap in the rails. Its ornament is simplified. The monochrome photograph does not establish paint or fabric colors.

[Higinbotham, pp. 223–224](https://archive.org/details/reportofpresiden00worluoft/page/223/mode/2up) documents electric launches and gondolas in service by late June. The photographs establish fair-season appearances. They do not fix the location of a particular craft, the Japanese boat's schedule or departures on July 1. Existing placements, counts and movement are unchanged.

## Boarding detail

[Flinn, p. 81](https://archive.org/details/officialguidetow00flin/page/81/mode/2up) locates the Horticulture landing at the central terrace. [Page 123](https://archive.org/details/officialguidetow00flin/page/123/mode/2up) describes the terrace and landing at the Woman’s Building. Neither source provides construction drawings for the floats. Timber rubbing strips, paired fenders, posts, rope turns and a removable boarding plank are reconstructed details. The launch alongside each float has a gap in the seating and three steps down to the floor. The plank bridges approximately 0.67 m of open water between the float and the side of the boat. These details depict how boarding could have worked. The walkable route still ends on the float.

For a close view at Horticulture, stand on the north half of the float at east 4422.57 m, north −11377.12 m. Look south-southeast at bearing 159° and tilt down 13°. The mooring line crosses the near end of the view and the plank enters an open bay toward midships.

## The boatmen at work (T-4434)

The boatmen hold their helms as the 1933 men do. The electric launch's pilot stands at a small wheel on a pedestal aft, and the wheel turns on its shaft as she turns. The gondolier and the Japanese boat's man stand on the after deck and hold a stern oar in a crutch, which swings and dips through its stroke under way. The gondola's working oar replaces the after starboard oar that rested along her side. The sailing boat's man has no gear, because a tiller would sit below a standing man's knees. Plates 43, 51, 52 and 67 show the boats but not how they were steered or rowed. The wheel, the crutch, the stations and the stroke are reconstructed (L-1893-boatmen-hands-4434). `node tools/test_boat_crew.mjs` checks the reach, the blade at the water and the motion.

## Verification

Run `node tools/test_water_transport_1893.mjs` from the 4D directory. The test checks both renderer detail settings, both coordinate conventions, the clear aisles, benches, canopy profiles, oar blades over water, raised prows and the plank and step heights at both berths. It also checks twelve walks onto and off the floats, water ripples and clearances to boats and bridges. `node tools/test_fair_districts.mjs` checks the pier study's low hull vertices against the water mask.
