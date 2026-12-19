# Lagoon traffic on the 1933 fairgrounds

[Passenger views and reconstruction notes](RIDING-VIEWS.md)

## What the 1933 evidence establishes

The scene date is July 1, 1933. The [official guide, printed p. 195](https://archive.org/details/officialguideboo00centu/page/n208/mode/1up) names the five shuttle calls in the first five rows below. It gives 15 cents per stop, afternoon and evening lagoon round trips, and gondola hire at $2 per person per hour with a 50-cent minimum for 15 minutes. [Page 144](https://archive.org/details/officialguideboo00centu/page/144/mode/1up) describes colorful launches and Venetian gondolas. These records support the seasonal service. The fleet size, mooring assignments and timetable for July 1 remain unknown.

The [Electrical Building description on p. 53](https://archive.org/details/officialguideboo00centu/page/53/mode/1up) and the itinerary on p. 216 put a landing for motorboats and gondolas beneath the red pylons. Visitors can board the stationary launch here too. The five-stop list omits this landing. The width of the reconstructed staircase remains uncertain.

| Location | East, north in metres | Heading from shore |
| --- | --- | --- |
| North Entrance | 2111.7, −2304 | 90° |
| Federal Building | 2304, −2741 | 285° |
| Hall of Science | 2092, −3000 | 72° |
| Enchanted Island | 2341.5, −3340 | 270° |
| Venetian Bridge, west end | 2203, −3770 | 54° |
| Electrical Building Water Gate | 2302, −3125.7 | 270° |

These are estimated bank crossings along the reconstructed [April 1933 Sanborn shoreline](https://www.loc.gov/item/sanborn01790_190/). The five shuttle gangways start 8 m inland. The Water Gate gangway meets the low apron at the foot of the stairs. The 2.5 m width, linked boarding float 0.58 m above the lagoon, covered launches, lockers, spacing, paint and mooring gear are reconstructions. The floats remain at the scene water level. See [Riding the Lagoon boats](LAUNCH-SERVICE.md) for the shuttle circuit and the Water Gate gondola. No dated site for a separate boat storage structure has been confirmed.

## Approaching the boats

Look across the water from opposite the red pylons. At the foot of the [Electrical Building photograph, printed p. 56](https://archive.org/details/officialguideboo00centu/page/n63/mode/1up), a launch has a light side below an open row of passengers. A tree hides one end. A narrow wake diverges astern. Compare the [project copy](https://kevinrhaas.github.io/chicago-images/fair-1933/files/guide-electrical-court.jpg) with the two low launches in motion. The photograph supports the open silhouette. It cannot establish the number of seats, helm fittings, hull dimensions, exact paint or wave pattern. Three shuttles carry estimated canvas awnings. The other four have open seating. A covered motorboat remains tied to the Water Gate float. The forked oar rest and toothed bow iron follow the Venetian type named by the guide.

Approach the landing on foot. Five fare boards repeat the guide’s 15 cents per stop. The board at the Electrical Building names gondolas instead. The boards themselves, their wording and the lamps are reconstructions. The guide describes evening service, which calls for a visible edge to the float. Sills and post feet follow the ramp grade. The seating supports and helm stay outside the short bridge onto the boat. Check these details again if a view of the berth becomes available.

## Admiral Byrd’s exhibition ship

On [Sanborn image 2](https://www.loc.gov/resource/g4104cm.g017901933/?sp=2) the proposed pier reaches a clearly named ship, *City of New York*. The stern midpoint near pixel (5018, 5660) projects to E 2102.50, N −3621.08. The bow near (5314, 5586) projects to E 2124.51, N −3662.04. The model follows this roughly 46.5 m outline. The inferred beam of 9.44 m allows for the narrowing sketch. The gangway meets the existing Byrd pier approach near E 2088.41, N −3652.32. Credit Library of Congress, Geography and Map Division, Sanborn Maps Collection.

The [guide photograph and description on p. 124](https://archive.org/details/officialguideboo00centu/page/n135/mode/1up) show three masts, bare yards, a raised stern house, a bowsprit and strings of flags. The location near the Venetian Bridge agrees with the west shore of the South Lagoon on p. 184 and the [25-cent exhibition between The World a Million Years Ago and the Havoline Thermometer on p. 207](https://archive.org/details/officialguideboo00centu/page/n220/mode/1up). These independent descriptions support the approximate berth. The finished pier shape, exact July position, paint, signal colors, rigging dimensions and guardrails remain uncertain. The walk reaches an open section of the deck. The museum below deck is outside this reconstruction.

Compare the spars against the sky in the [guide plate](https://archive.org/details/officialguideboo00centu/page/n135/mode/1up). Four long yards cross each of the two taller masts. The middle pair sits close together. On the central mast their apparent levels rise roughly 29, 43, 47 and 73 percent of the height from deck to masthead. These are approximate proportions measured in an oblique view. The smaller crosspieces at the mastheads, the platforms, shrouds and braced approach follow the visible lines. The rail intervals, ladder spacing, window divisions and bowsprit supports are estimates.

## Walking and motion checks

Run `node tools/test_lagoon_boats_1933.mjs` from `chicago/4d`. It uses the scene heightfield and walker in both detail tiers. It crosses each gangway in both directions at ordinary and sprint speeds, checks drawn heights against walking heights, checks both ends of the expedition ship against the map, and follows three excursion launches and their wakes through the water. All eight moving launches call at each of the guide’s five stops. An inferred passage beneath Science Bridge links both lagoons. Reduced motion pauses the lagoon fleet until a visitor boards or requests a boat. The 1933 flag system drives the ship’s cloth. Water uses the existing sky reflections and the Ultra screen-space pass where enabled.

The same test checks clearance along both sides of the boarding aisle, sign lettering above the rails and the actual spacing of the yards. It also checks reflection heights against the drawn decks and awnings of the nine small boats. The ship remains outside that simplified reflection model.
