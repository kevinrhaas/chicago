# The peoples' villages and the whaler Progress (T-4433)

What the 1893 world now draws on the strip east of South Pond, in the Esquimaux Village by the 57th Street entrance, and alongside South Pond's east bank; where each comes from; and what is left open. The liberty is [L-1893-peoples-villages-4433](../../../LIBERTIES.md). Module: `renderers/web/js/peoples-villages-1893.js`; gate step: `tools/test_peoples_villages_1893.mjs`.

## Placing the handbook's squares

Wade's [Rand McNally handbook](../../../../data/sources/rand_mcnally_handbook_1893.json) indexes the grounds on its map by squares: letters run north to south, numbers west to east. Thirty-two buildings the world already draws, each with its square in the handbook's index (Electricity L 18, Machinery Hall P 19, Agriculture O 22, Leather P 24, Forestry Q 25, Kansas A 15, Idaho A 17 and the rest), fit a square's centre in project metres by least squares (letter index r from A = 0, number c):

    e = 2526.23 + 1.647 r + 119.454 c
    n = −10343.30 − 116.831 r − 7.395 c

Residuals are within about ±60 m, half a square. The places then read:

| Site | Handbook | Square centre (e, n) | Drawn at |
|---|---|---|---|
| Ethnographical exhibit | O 24, "along the banks of South Pond" | 5416, −12156 | strip between the pond's east bank and the Intramural trestle, (5370–5410, −12190..−12255) |
| Old Whaling Bark Progress | P 24, "southeastern part of South Pond close to the Ethnographical exhibit" | 5418, −12273 | moored on the east bank at (5360, −12290) |
| Esquimau Village | A 14, on the left inside the 57th Street entrance | 4199, −10447 | stockade centred (4240, −10456), between the Intramural's northwest turn and the walk to the North entrance |

Flinn p. 54 independently puts the outdoor ethnographic exhibit on the east and southeast shores of South Pond west of Leather ([EXHIBIT-REGISTER.md](EXHIBIT-REGISTER.md)).

## Who was there, and when

* **Kwakwaka'wakw** (the plates' "Quackuhl"; Fort Rupert people in the handbook): a camp on the borders of South Pond "near where the whaler Progress lay" (Dream City, "The Totem Poles"). The plate shows a cedar-plank gable house with a painted front, poles before it, a canoe on the bank and Leather behind. They had arrived by April (Chicago Times, 16 April 1893, via Beck). Peabody prints name George Hunt, David Hunt, John Whonnock, King Tom and the man called Chicago Jim.
* **Penobscot**: four families from Old Town, Maine, in birch-bark wigwams near the Ethnological Building, paddling birch canoes on South Pond (Dream City, "Penobscot Indians"; the plate shows three wigwams with the Intramural trestle behind). Described in the Inter Ocean of 9 July; arrival date not found, so drawn every fair day.
* **Iroquois**: the bark house at the left of the Penobscot plate belonged to New York State's exhibit. They arrived at the end of June (Inter Ocean, 29 June 1893, "Famous Indians Arrive", via Beck); drawn from 29 June (`fair-calendar-1893.js`).
* **Labrador Inuit**: 59 recruited in summer 1892, in Chicago from October 1892; weeks before the 1 May opening, disputes over their treatment led several families to leave and set up a rival village outside the grounds, and cases went to the Cook County courts (MUN thesis). Dream City shows the stockade nearly deserted, with one semi-spherical hut. The handbook lists their dogs, sledges, spears, stoves, canoes and lamps; 25 cents.
* **The Progress**: built 1842 at Westerly as the Charles Phelps (362 tons, 107.6 ft); in Chicago from July 1892; "moored along the eastern side of the South Pond"; re-rigged, sparred and painted; her saloon held whaling gear and mementos of 1871, when 33 whalers were abandoned in the Arctic ice; 25 cents.

## Decisions

* The house front is painted plain and the poles carry only bands and two pairs of wings: the plates are 384 px across and the crests cannot be read. Inventing Kwakwaka'wakw crests would be inventing someone's family property.
* The Inuit ticket booth stands inside the gate: the walk to the North entrance runs close outside the stockade's east side.
* The Progress is the 1871 fleet's lakes bark scaled to 32.8 m on deck. Her topsides are painted black. Her gangway runs square from her side until it is 2.5 m onto the bank; her deck and gangway are walkable decks.

## Left open

* No residents are drawn. None of the fair crowd's dress fits any of these peoples, and the plates are too small to dress them from.
* House paintings and pole carvings, from a readable photograph.
* The Penobscot arrival date.
* The Inuit families' rival village outside the grounds: its place is not known.
