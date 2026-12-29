# Sidewalk clearance in July 1933 · T-4750

## What changed

Looking north from E 1423.5, N −4100 at eye height, the old board fence crossed the sidewalk and street. The fence came from an inferred rear lot line. No source establishes private ownership across the public way. The reconstructed yard now ends before the first street it meets. The adjoining house stays put.

The pairs below use the same Light renderer, camera and clock within each pair. People are hidden to show the paving and street furniture.

| Location | Before | After |
| --- | --- | --- |
| South Side, facing north | ![Board fence across the walk](sidewalks/south-before.jpg) | ![Open walk with a fence ending in the yard](sidewalks/south-after.jpg) |
| South Cottage Grove Avenue | ![Interrupted sidewalk](sidewalks/cottage-before.jpg) | ![Clear sidewalk](sidewalks/cottage-after.jpg) |
| Northern States entrance | ![Kiosk at the bend](sidewalks/states-before.jpg) | ![Kiosk to one side](sidewalks/states-after.jpg) |
| Hollywood | ![Post on the centerline](sidewalks/hollywood-before.jpg) | ![Piers under the canopy](sidewalks/hollywood-after.jpg) |

## South Side

The [lot study](SOUTH-FABRIC.md) explains the street section. At a diagonal crossing, a house can fit its lot even when the nominal alley lies across another street. The generator now measures the entire fence from its yard end. It stops at the first public reservation and discards short remnants. It checks the whole garage and ash box, fits porch steps to the available depth, and leaves out rear decks without room. A tree in the way can move to a grass strip within half a lot. Otherwise that tree is omitted.

The sweep includes 418 street segments, with sidewalks along 400 alignments, both sides, plus 667 residential walks behind grass strips. The area check reserves the entire kerb section, even where part of it is planted. An edge contact counts. The sidewalk and road columns can count the same object. They measure overlaps, not the number of impassable streets.

| Original object | Touches sidewalk reservation | Touches road | Either |
| --- | ---: | ---: | ---: |
| Yard fence | 241 | 148 | 245 |
| Shed or garage | 76 | 60 | 86 |

The rebuilt scene has 8,537 yard fence segments and 2,756 sheds or garages in the plan. Neither intersects those reservations. The model allows 12 cm for fence endpoint rounding and setbacks. It retains the ordinary kerb walk where shifting it inward would enter a building. Short strips of grass on skewed lots had forced a detour around five trolley poles on South Cottage Grove. At those lots the continuous kerb walk replaces the isolated inset section. Where an inset walk meets the public sidewalk the model paves the turn, for 1,221 connections. Another 113 ends have no adjoining kerb walk within the grass strip. The survey cannot establish a connection at those ends. Check the underlying street coverage before extending them.

A separate Full and Light scan combined 800 kerb strips, 667 inset walks and 1,221 turns. It subtracted grass and roadway, inset the result by the walker radius (34 cm), and checked for cuts from collision footprints and low mesh sections, including the yard fence lines and tree trunks. No remaining cut split off another square metre of walking surface or covered 35% of a connected section. These cutoffs distinguish blocked passages from small edge contacts. In particular the trolley poles remain in place. Five 20 m checks beside them on Cottage Grove retained 1.52–1.60 m of passage.

The elevated train stairs and viaduct need a height check. Both Lake Park Avenue sidewalks used to hit an invisible wall beneath 31st Street, near E 2127, N −5357. The upper guards now apply to the bridge deck. The four guard sections still hold a walker on the deck. The 18 station stair crossings allow passage below.

## Fairground paths

The 2,344 m western perimeter fence misses the mapped walking lines. The existing Greyhound fence runs flank the express lane. Neither needs a gap cut through it for the tested routes. The Northern States entrance kiosk moved 6.65 m along its forecourt. Seven Hollywood canopy piers moved 1.45 m under the canopy. Four lamp standards, nine benches and three planters moved aside on the same paving. The Saturday visitor circuits follow the revised clearances. At the Hall of Religion and Hall of Science, groups file past two narrow bends on the surveyed line. These positions are estimates. The mapped paths, exhibit footprints and fixture counts are unchanged.

### Repeat the checks

- Run `node tools/test_south_fabric_1933.mjs` for the whole lengths of fence panels, garage corners, potential ash boxes, and both rendered detail tiers.
- Run `node tools/test_south_access_1933.mjs` and `node tools/test_elevated_1933.mjs` for walks above and below the crossings.
- Run `node tools/test_fair_routes_1933.mjs` for 304 routes and 134 rounded variants in both directions and both tiers, including the 59 flagged routes. It also checks the short approach to the kiosk and casts rays through furniture at 46 and 86 cm. A pass establishes clearance on those lines. It cannot certify every possible diagonal shortcut.

## Fences and queues to investigate for July 1, 1933

This list records the baseline before [T-4755 added the lines and boarding facilities](FAIR-LINES.md). Confidence refers to the historical use. Exact positions and queue lengths need separate evidence. Keep the public walking line clear and use the shared visitor models for short, time-dependent queues.

1. **Greyhound express lane at Soldier Field · high confidence.** The [1933 Official Guide, pp. 143–144](https://archive.org/details/officialguideboo00centu/page/n154/mode/2up) describes a fenced mainland lane and shows rope stanchions. [Bartley, June 1933, p. 9](https://www.lib.uchicago.edu/ead/pdf/century0515.pdf#page=10) confirms dime turnstiles. Compare [Sanborn, image 1](https://www.loc.gov/resource/g4104cm.g017901933/?sp=1) with the four paired runs in `fair-buses-1933.js` (115 m per side). The mapped lane is about 418 m and includes crossings. Review short fence returns and boarding controls at `stadium` and `stadium_back`, which lack furnished stops. Preserve the Illinois, colonnade, Swedish and Czechoslovak crossings. Only five of the 35 modeled directional stops have furniture. Check stops individually before extending that treatment to the island.
2. **North and 31st Street entrances · high confidence for fare controls.** [Lohr, p. 208](https://archive.org/details/fairmanagement00lohrrich/page/208/mode/1up) describes three-bar admission turnstiles. Sanborn images 1, 4 and 5 show booth groups. The scene staffs five North, three 23rd Street and two 31st Street windows. Only 23rd has the coordinated arrival lines and collection lanes. Adapt `gate-arrivals-1933.js` and `edges-1933.js` to the other two sites, keeping exits and through paths open. Confirm lane counts against entrance photographs.
3. **Adler Planetarium · high confidence.** [Lohr, p. 171](https://archive.org/details/fairmanagement00lohrrich/page/171/mode/1up) records long lines by 10 a.m. The [Guide, p. 43](https://archive.org/details/officialguideboo00centu/page/43/mode/1up) lists hourly shows. Existing visitors stroll or pause. Add a small waiting group before shows beside the west approach, clear of stairs, doors and both pool walks.
4. **GE House of Magic · high confidence for waiting, uncertain location.** [Lohr, p. 135](https://archive.org/details/fairmanagement00lohrrich/page/135/mode/1up) records long waits. The Guide’s General Electric entry places the show in Electrical. Visitors currently circulate without a show queue. Locate the auditorium entrance before placing the line. It may have been indoors.
5. **Wings of a Century · medium confidence.** The [Guide, pp. 220–221](https://archive.org/details/officialguideboo00centu/page/n233/mode/1up) lists paid evening performances. `pageant-1933.js` supplies stands and visitors. Check for a separate ticket line near the grandstand before curtain. Keep tracks and the free railway exhibition clear.

**Avoid duplication.** Both Sky Ride terminals, Flying Turns, Bozo, Midway games and House of Tomorrow already have queue behavior. The western steel perimeter extends to 31st Street. Its continuation toward Oakwood needs a dated alignment. Use 1933 evidence before adding barriers. A crowd alone establishes no rail layout.

Source IDs are `century_of_progress_1933_official_guide`, `century_progress_visitor_guide_june_1933`, `sanborn_1933_century_progress` (April plan) and `lohr_fair_management_sky_ride` (1952 retrospective covering both seasons). The June report establishes pre-July service. Lohr’s 1932 test station and changes specific to 1934 are excluded.
