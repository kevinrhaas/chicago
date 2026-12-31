# Two Movie-of-U shops on the Venetian Bridge

T-4663 · Audit B04 · July 1, 1933

The [Official Guide, printed page 186](https://archive.org/details/officialguideboo00centu/page/n197/mode/1up)
lists Clifford J. Gordon operating “Movie-of-U” photographic machines in **two
stores** on the Twenty-third Street bridge. It gives neither a count of
machines per store nor a description of their operation. The [shopping
section, pages 123–124](https://archive.org/details/officialguideboo00centu/page/n134/mode/2up)
describes 19-foot frontages and glass show windows for the plaza and bridge.
It mentions both photographic and movie studios. The concession entry alone
locates Gordon’s two stores on the bridge itself.

In the [Koss panorama](https://www.loc.gov/pictures/item/2007663371/), look
behind the Maxwell House label. The low repeated shop bays follow the bridge
in a continuous band above the dark walkway. The [existing bridge
study](BRIDGE-DETAIL.md) documents the projecting strip and assessed
frontage divisions. The simulation keeps that strip, the transoms, window
frames, shallow sills, roof and shop barriers. The glass is represented by
a clear sightline through the frame. No lettering or equipment can be
identified for these two tenants from that view.

## What the two windows show

Walk toward Northerly Island. On the right beyond the taffy and flower
counters, look through the opening at E 2253.34, N −3804.28. In the second
right-hand row near the island, look at E 2331.04, N −3725.97. These are
conjectural assignments to two complete straight bays in the existing
[Sanborn](https://www.loc.gov/resource/g4104cm.g017901933/) shop runs.
Each allows a camera to face a stool along the frontage with a backdrop
behind the sitter. The fittings stay inside the row and leave space behind
the camera for an operator. The public approach stays on the deck.

One machine per shop, the exterior casing, lens, stand, stool, curtain,
work shelf, sample mounts and colors are reconstructions. The two layouts
face opposite ways. The window display omits customer likenesses, readable
prices and product claims. No printing or dispensing mechanism, payment
method, staff schedule or July 1 opening time is known. A lease diagram,
dated interior view or Gordon equipment specification could settle these
choices. Keep the etched metal profile concession and other studios separate.

## Checks

Run `node tools/test_photo_stores_1933.mjs` and
`node tools/test_bridge_detail_1933.mjs` from the 4D directory. In both
detail settings, rays from visitor height must reach the equipment. A
sightline from the seated position must reach the lens without an
obstruction. The background must clear the seat. The rail and walking
geometry must agree between settings.
