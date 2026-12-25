# Direction signs and waste cans at the 1933 fair

On [page 9 of the June 1933 visitor instructions](https://www.lib.uchicago.edu/ead/pdf/century0515.pdf#page=10), E. Ross Bartley told visitors to identify buildings and find their way by the “large white signs sprinkled up and down the thoroughfares, like street signs.” On [page 8](https://www.lib.uchicago.edu/ead/pdf/century0515.pdf#page=9) he described waste cans as “distributed generously all over the grounds” and asked visitors to use them for papers and cartons. Bartley directed promotion for the fair. His advice appeared before July 1.

[Lohr, *Fair Management*, page 263](https://archive.org/details/fairmanagement00lohrrich/page/263/mode/1up) mentions the sale of waste paper containers after the exposition. Neither source supplies a total, spacing rule or inventory by street.

## What to look for

Walk south from the North Entrance along the Avenue of Flags. At the Fourteenth Street crossing the arrows point north toward the entrance, east toward Administration and south toward Sears and the Hall of Science. Go to **Infant Incubators** to compare a more ornate four-level post with the [close photograph](INCUBATORS.md). At the Venetian Bridge, look for a post on each bank. Signs on the southern stretch of the Midway give way to directions for the demonstration homes and the transport exhibits.

The [photographic study](INCUBATORS.md) covers five modeled posts at four sites. Those five retain their individual designs and readings. A [daylight view at General Exhibits](https://archive.org/details/officialpicture0chic/page/n16/mode/1up) also shows posts on opposite sides of the approach. The new signs there follow the street layout. Their boards have reconstructed destinations.

## How to read the survey

The [additional register](../../../../data/traces/fairgrounds/1933/wayfinding.json) has 92 posts with 485 arrow boards and 277 cans. With the earlier five posts and 33 cans this gives **97 posts and 310 cans** in the scene. These are model counts. The period material supports the widespread use of both objects, but the precise locations, captions, colors, sizes and hardware remain uncertain.

* I selected junctions and approaches on the [1933 Sanborn sheets](https://www.loc.gov/resource/g4104cm.g017901933/) as registered by the project's walk surveys. Signs favor entrances, both ends of the three bridges, changes of direction, the Midway and exhibit groups. The [Official Guide](https://archive.org/details/officialguideboo00centu) supplies the itinerary, names and facilities.
* The targets are keyed to visitor positions. The two Sky Ride towers have distinct captions and use their [boarding approaches](SKY-SERVICE.md). Arm bearings run clockwise from north and follow the general direction of travel. A single arm may point toward several stops on the same avenue. It indicates a direction at a junction, without promising a straight walk across the entire intervening ground. Dark TOILETS boards indicate mapped conveniences. The survey makes no claim about opening hours or fees.
* Candidate sites came from the outside of the level paving, about 0.58 m beyond its edge. I screened for buildings, ponds, roads, decks, plantings, visitor stops, pedestrian circuits and transport paths. I favored cans near stands, seating, transit stops and intersections, then filled gaps along the walks. Each new can stands at least 4.8 m from a signpost. The inferred green steel body has reinforced bands, an open rim and two handles in the close view.
* The register retains the reviewed coordinates so later edits to the pavement do not move signs silently. Check the bearings and legibility with `node tools/test_fair_fingerposts_1933.mjs`, the can profile with `node tools/test_fair_cans_1933.mjs`, and clearances with `node tools/test_fair_strollers_1933.mjs` and `node tools/test_fair_routes_1933.mjs`.

## Finding lunch, water and comfort stations

Type **restroom**, **bathroom**, **washroom**, **toilet** or **comfort station** in Go to. Each finds the same nine mapped sites. The North Entrance has two buildings under one listing. There are 32 TOILETS arrows in the additional register. Eight sites have new dark boards facing their approaches. The Midway washrooms retain their own lettering.

[Bartley, June 1933, printed p. 8](https://www.lib.uchicago.edu/ead/pdf/century0515.pdf#page=9) describes comfort stations in every display building and most concessions. The map covers exterior stops identified on the [April Sanborn plans](https://www.loc.gov/resource/g4104cm.g017901933/). The indoor service network remains unmodeled. The [photograph at Infant Incubators](INCUBATORS.md) supports dark wayfinding arrows. The location, proportions and enamel finish of the boards on the buildings are estimates. The six plain washroom buildings use high windows for privacy and narrower doors. The South Entrance has an estimated side entrance beside the concession.

Search for **eating areas** to find 22 dining locations and the **Free picnic grounds**. Some dining rooms were inside other attractions. Go to takes you to the host building’s exterior. The [1933 guide, pp. 133–136](https://archive.org/details/officialguideboo00centu/page/n144/mode/2up) gives the following leads.

| Search for | Where to look |
| --- | --- |
| Cafeteria or rooftop lunchroom | Sears, Roebuck |
| Crown Grill, Walgreen or Triangle | Hall of Science |
| Café de la Paix, La Rotonde, Du Dôme or Le Select | [Streets of Paris](PARIS.md) |
| Schlitz Oasis | Electrical Group |
| Toy Town Tavern | Enchanted Island |
| Brown Derby | Hollywood beach |

The guide also describes meals at the Czechoslovakian and Japanese pavilions, the Oriental and Miniature villages, Food and Agriculture, and Horticulture. The [Dance Ship](DANCE-SHIP.md) offered dining and dancing. For the separate resting place overlooking the lagoon, search **Lido parasols** at [Time-Fortune](TIME-FORTUNE.md#finding-a-seat).

Seven new arrows indicate the lawn, and twenty more point to the restaurant near the diorama, Carlson’s, Edwards’ Rancho, Fisher’s, Rutledge Tavern and the Victor Vienna Garden Café. The wording and the assignment of arrows to posts are inferred. **Drinking water** finds five examples of the [thirty circular fountains](LAWNS.md#drinking-water-on-the-way-to-the-halls).

The [Official Guide, p. 145](https://archive.org/details/officialguideboo00centu/page/n156/mode/1up) puts the picnic grounds beside the Scout camp, south and east of the Federal Building. Visitors could bring their own food. The model places 37 tables there. Twelve have wrapped sandwiches and cups at two occupied places, six with paper sacks. The specific lunches and the timber trestles are interpretations. Fifteen other tables belong to the Pabst garden. They keep their parasols.

### In the app

[Download the visitor map (PDF)](visitor-views/visitor-map.pdf) for the nine restroom locations, eleven selected eating areas and thirty drinking fountains.

![Visitors eating at the free picnic grounds with the Electrical Group in the distance](visitor-views/picnic-lunch.jpg)

Picnic lawn looking southwest, E 2621.53, N −2828.66, eye height 1.65 m, heading 220°, field of view 40°.

![High windows and the TOILETS board over the Food and Agriculture doorway](visitor-views/comfort-station.jpg)

Food and Agriculture approach from E 2497.79, N −2609.48, facing E 2485.45, N −2600.79, eye height 1.67 m, field of view 42°. Visitors are hidden in this view to show the entrance.

## Where Go to sets the visitor down (T-4606)

`node tools/check_goto_stands_1933.mjs` looks from every stand of the fair without a browser. It builds the scene, puts the walker on the stand, and draws the built geometry as a 96 by 60 picture. It fails a stand where the walker is pushed aside, where the first wall is under 3.5 m ahead, or where one plain face fills half of the middle of the view and hardly a door or window shows. `--around <id>` pictures a stand off each long wall of a place, `--try` a proposed one, and `--sheet` writes the pictures.

It cannot tell which side of a hall is its entrance. The fair records carry no doors (only the comfort stations name a front), so a stand can pass while it looks at a well-drawn side. The fronts below were chosen by eye from the pictures and from what each building's own notes cite.

| Moved to | Places |
| --- | --- |
| The front its picture shows | Adler Planetarium's steps; Dairy (guide, p. 76); Foods and Agriculture; the Court of States; the Illinois Host House (guide, p. 90); the first General Exhibits pavilion (guide, pp. 97 and 99); American Radiator's garden front; the Hall of Science's north court; Christian Science; the Italian and Japanese pavilions; the Maya Temple's stair; Johns-Manville's curved front; the Royal Scot at the railroad exhibition |
| The front, from a blank side or rear | The Midway Funhouse, the Egyptian temple, the Lincoln Group's birthplace cabin, the scout camp's tent street, the archery ground |
| Farther back | The Field Museum's portico, Soldier Field's colonnade |
| The street front, off the grounds | The Chicago Bee, Olivet Baptist, Quinn Chapel, the Eighth Regiment Armory, the Soldiers' Home |

A fingerpost's arm may agree with a place's stand, with what the stand looks at, or, within 20 degrees, with a corner of the place's own plan. The last was added here: the Hall of Science is 200 m long, and a post beside its wing points at the wing, not round it to the north court.

