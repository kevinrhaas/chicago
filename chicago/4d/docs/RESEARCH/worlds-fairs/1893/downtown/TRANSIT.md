# Downtown transport and the river in July 1893

The [1893 guide](https://archive.org/details/randmcnallycosbi00lawr) gives street-by-street directions for both South Side cable circuits and identifies successive pivotal river bridges. Its [source record](../../../../../data/sources/rand_mcnally_1893_downtown_transport.json) lists the pages. The models are still views. They show no passengers, timetable or documented instant of operation on July 1.

## Surface cable cars

On pp. 44–45 the State Street cable turns east along Madison, north on Wabash, west on Lake and south along State. The Wabash and Cottage Grove line turns east on Madison, north on Michigan, west on Randolph and south on Wabash. Each itinerary follows the [registered intersections](street_centerlines.geojson) and appears on the map. Tracks stop short of Congress at the edge of this reconstruction. They continued south. Neither circuit is an elevated railway.

The carriageways show paired running rails and the central cable slot. Grip cars between Monroe and Adams carry the guide's Sixty-third Street and Jackson Park destinations. Paint, lettering, grip controls and open benches are interpretations. Track spacings, switches and intersection details are schematic. The street returns toward Van Buren receive curbed stone sidewalks. The stone is an inference from downtown practice, including the guide's description on p. 147. The sidewalk material could vary even between adjacent buildings.

## Main stem and lakefront

The [river view on pp. 158–159](https://archive.org/details/randmcnallycosbi00lawr/page/158/mode/2up) numbers State third and Dearborn fourth from the mouth. It describes bridges turning on centre piers. Both models show closed spans. They extend the two South Water street junctions north across the registered channel. Their full walking decks, including approaches, reach dry ground beyond the banks. Each deck has a footway on either side of the trusses. The guide also mentions lights at the State crossing on p. 107. Dimensions, trusses, abutments, lights and north landing lines are estimated. The diagonal Rush crossing and movable railway bridge need separate alignment evidence.

A market wharf lies between these crossings. The guide describes river access for fruit boats at South Water and shows steam tugs. This timber quay, cargo and tug illustrate those activities without attributing a particular berth or ship. No identification with the Goodrich docks farther east is intended.

The guide puts the Illinois Central on the lakefront. Beside Lake Park a representative pair of tracks follows the [registered crest](registration/source_traces.geojson) from the [1892 sheet](../../../../../data/sources/rm_1892_chicago_ne.json). A 20 m inland offset keeps sleepers and ballast clear of the bank. Counts, offsets, ties and gauge are reconstruction choices. The yard throat, train movements, exact utilities and farther connections are unresolved.

## Verification

Run from the 4D directory.

```sh
python3 tools/build_fair_context_1893_downtown.py --check
node tools/test_downtown_transit_1893.mjs
```

The compiler checks land and water geometry. The integrated test loads both display levels, compares cable itineraries with the registered grid and checks the transit map. It walks both ways across each road and adjacent footways, onto the quay and along both sides of State and Wabash from Congress to South Water. It also compares the displayed decking with the walking surface above the water.
