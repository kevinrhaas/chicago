# Downtown street context, July 1893

The 21 registered centerlines cover Dearborn, State, Wabash and Michigan from South Water Street to Congress. The runtime layer groups the source readings into 14 street names and 64 segments, totaling 8.87 km. Its visible rectangles are 10.5 or 12 m wide. The Rand McNally map supplies the centerlines, while the atlas checks the period names and general street reservations. The visible widths, surface colors and seam lifts are reconstructed. [Rand McNally northeast sheet, 1892](https://www.lib.uchicago.edu/e/collections/maps/chi1890/G4104-C6-1892-R3-NE.html) · [Greeley–Carlson volume 1, 1891–1892](https://dc.library.northwestern.edu/items/bb118ea9-6fbc-4fe5-a335-f68710ed5c8f)

The full width of every band is on dry land, at least 24.69 m from mapped water. The streets occupy a discrete 438 by 1,271 m part of the downtown field. The 24 block envelopes retain the patterns defined by the streets. They are available as evidence for later parcel work, with the runtime layer confined to the street bands.

Run `python3 tools/build_fair_context_1893_downtown.py --check` in `chicago/4d` to compare the compiled layer with the retained centerlines and the district water mask. The shared renderer reads it through `fair_neighborhood` and supplies the street lines to the in-world map and location display.
