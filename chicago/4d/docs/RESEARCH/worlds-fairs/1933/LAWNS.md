# Seats, umbrellas and stands on the 1933 lawns (T-4403)

The owner, walking the 1933 fair: "so many open areas". The fair's own accounts describe lawns furnished for a resting crowd, but none of them maps the furniture. This page records what each source says and where the model puts it. Every site is a liberty (L-1933-lawn-furniture).

## What the sources say

| Thing | Evidence | In the model |
| --- | --- | --- |
| Chairs and benches | [Official Guide, p. 145](https://archive.org/details/officialguideboo00centu/page/n156/mode/1up): "Thousands of gayly colored chairs and benches, scattered throughout the grounds." The concession register on [p. 188](https://archive.org/details/officialguideboo00centu/page/n199/mode/1up) gives the chair-and-bench supply to the Standard Manufacturing Company. | 126 folding chairs in red, blue-green, yellow and green, in loose groups facing the lake, the lagoon or one another. |
| Giant umbrellas | [Lohr, *Fair Management*, p. 94](https://archive.org/details/fairmanagement00lohrrich/page/94/mode/1up): umbrellas with gay coloured covers, a pipe ring hung from a centre column and guyed, large enough for eight benches. | 21 umbrellas, 4.6 m high and about 8.5 m across, each over a ring of up to eight benches. |
| Picnic grounds | Guide [p. 145](https://archive.org/details/officialguideboo00centu/page/n156/mode/1up) and [p. 136](https://archive.org/details/officialguideboo00centu/page/n147/mode/1up): a large area south and east of the U.S. Government Building, on the lake front, with free conveniences beside the Boy Scouts' camp. | 37 picnic tables in loose clusters on the lakeside lawn east of the Court of States, with three umbrellas, two fountains, cans and a row of stands by the walk. The Boy Scouts' camp is not built. |
| Food and drink stands | Guide p. 136: "innumerable sandwich shops, hot dog stands, and specialty concessions"; p. 185: Century Griddles, 47 sandwich shops. [Lohr, pp. 165-166](https://archive.org/details/fairmanagement00lohrrich/page/166/mode/1up) counts about 400 stands (hot dogs, Coca-Cola, Orange Crush, root beer, ice cream, popcorn, candy, souvenirs), "usually in grouped shopping centers". | 32 more stands, in rows of three or four fronting a walk, with a can at each end. The model now has about 125. Operators are not assigned. |
| Drinking fountains | [Lohr, p. 248](https://archive.org/details/fairmanagement00lohrrich/page/248/mode/1up): 30 circular fountains with fifteen fixtures each. | 7 round fountains with fifteen bubblers, near the stands and picnic grounds. |
| Waste cans | [Lohr, p. 263](https://archive.org/details/fairmanagement00lohrrich/page/263/mode/1up) lists waste paper containers among the furniture sold off; Bartley's June instructions ask visitors to use the cans. | 27 green cans by the stands and tables. |

## Where, and where not

Open lawn was mapped from the compiled walks, buildings and water (`data/context/1933.json`). The furniture went to the largest lawns: the Northerly Island lake front, the Agricultural Building's lakeside lawn and the Adler approach, the mainland lawns along the lagoon from the Avenue of Flags to the Hall of Religion, the lawns around the Midway, and the long lawns between the model homes, General Motors and Travel and Transport. Each piece clears the walks, the buildings, the water and the walking parties, so no walker's path changed.

The lawn south of the Horticultural Building stays empty. The [Kaufmann & Fabry panorama](https://www.loc.gov/pictures/item/2007663370/) labels the Pabst Blue Ribbon Casino and Hollywood there; those buildings are not yet in the model, and furniture would stand where they belong.

T-4419 built them there (`pabst_casino_1933`, `hollywood_1933` in lagoon.json), and the casino's garden now has fifteen tables with striped parasols round its dance canopy, from the Chicago Tribune's advertisement of 4 June 1933 (open-air gardens for 2,500; `tribune_1933_06_04_pabst_casino_ad`). Visitors now sit at the tables, on the benches and on the chairs near the visitor (`fair-sitters-1933.js`, L-1933-seated-visitors-4419); beyond 70 m the seats read empty. The same panorama shows the strip inside the fence west of General Exhibits as a narrow walk with lamps, not a lawn to furnish.

T-4435 furnishes the Midway's bare end lawns, which the round-4 audit found empty: the two lawns south of the Oriental Village gate, the lawn north of the amusement court, the long lawn beside it and the triangle at the Midway's south end. They get seven flower beds with a bench facing each side, eighteen shade trees, seven shrubs, a second row of three food stands facing the east walk, waste cans and a drinking fountain, all on the grass clear of the walks (L-1933-midway-lawns-4435).

T-4434 adds Hollywood's Brown Derby and its beach on the lawn east of the studios (`hollywood_beach_1933`). The guide (p. 135) says only "Now comes Hollywood, and the Brown Derby of Hollywood fame attracts diners", and the View Book (PDF page 40) lists the Brown Derby, an awning-covered beach and shops among Hollywood's five acres; the April map draws the parcel empty, its east side the lake shore. Nothing places either, so both are a modest reconstruction (L-1933-hollywood-beach-4434): a plain cream one-storey restaurant, 6 by 12 m, beside the island's east walk with BROWN DERBY on a brown band toward it (its form is not the Los Angeles hat), a 9 m strip of sand along 64 m of shore below it, and five striped awnings on posts. No bathers or diners are staged.

T-4442 builds the View Book's shops as a modest row of four booths south of the Brown Derby (`hollywood_shops_1933`, drawn by `drawHollywoodShops` in island-three-1933.js), between the island's road and the beach: each about 2.4 by 4 m and 2.9 m high, with an open counter toward the road, a coloured fascia and a striped awning, and no lettering. Their fronts stand 3.2 m from the centre of the Greyhound coaches' nearer lane and off the strollers' lanes. Nothing places, counts or describes them (L-1933-hollywood-shops-4442).

T-4442 also lays the door walks round 4 could not (L-1933-door-walks-4442, `DOOR_REACH`, `DOOR_ROUND` and `DOOR_SLOPE` in tools/fair_walks.py): the Pabst Casino gets one walk from its door nearest the lagoon walk, each of the Electrical Group's three shoreline radio booths gets a walk laid on the bank's slope, and Travel and Transport's north face gets one. These walks never pass through the building's own walls or over a surveyed lamp, bench or tree, and run within 45 degrees of straight out from the door. The doors in the courts between Travel and Transport's wings and its dome stay on their grass: every straight line from them to a walk crosses another part of the building.

## Not done

- No directional signboards: no source found here describes their form or sites.
- The Midway is not yet a continuous street of show fronts. The gaps between its shows are furnished with stands and seats, not new shows. T-4419 filled the largest gap on the west side with the Seminole Indian Village and Alligator Farm (The Billboard, 3 June 1933, p. 61; the April map's Florida Alligator Show). Still unbuilt from the April map: the Heydey ride, The Barrels, the Scenic Railway and the empty plot south of the village.
- The guide's fold-out map was not read for concession sites; it would replace most of the placements above.

The register is `data/traces/fairgrounds/1933/lawns-details.json`, compiled by `tools/fair_planting.py` through `tools/build_fair_context_1933.py`.
