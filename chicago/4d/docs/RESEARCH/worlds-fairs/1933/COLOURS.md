# Joseph Urban's colours on the 1933 buildings (T-4402)

The scene date is 1 July 1933. The fair was repainted for 1934, so only 1933 sources are used here.

## What the 1933 sources say

* **The palette.** The [Official Guide](https://archive.org/details/officialguideboo00centu), printed p. 20, "In Speech of Color": Urban used 24 colours: one green, two blue-greens, six blues, two yellows, three reds, four oranges, two greys, white, black, silver and gold. About 20 per cent of the painted surface is white, 20 per cent blue, 20 per cent orange and 15 per cent black. The other 25 per cent is yellow, red, grey and green. [Recto Verso](https://rectoversoblog.com/2009/12/09/joseph-urbans-rainbow-city/) gives 10,500,000 square feet painted and a blue-and-white Hall of Science tower. Its figure of 28 colours disagrees with the guide's 24. The guide is the 1933 source, so its figure is used.
* **Windowless halls.** Guide p. 23 says the buildings are windowless, with controlled, filtered ventilation. Sears "has a circulating air plant" (p. 101).
* **Building by building.** The guide's "Time Saving Trips Through the Fair" gives a `Colors:` line for many halls. The page numbers below come from the archive.org text layer's page markers. Check them against the scan before quoting them in print.

| Building | Guide (1933) | View Book plate | In the model |
| --- | --- | --- | --- |
| Administration | p. 23: "ultra-marine blue and yellow, with an entrance of silver"; p. 196: blue, yellow, silver | — | Blue and yellow wings unchanged. **Entrance block silver** (metal finish). |
| Sears Roebuck | p. 196: gray and blue | leaf 22: pale walls, deep blue tower panel | **Walls light grey, tower panel deep blue** (it was near-black). |
| Illinois Host House | p. 196: silver and gold | — | Already gold. Unchanged. |
| Hall of Science | p. 197: north and south blue and white, east red and white | leaves 20–21 | Already painted to the guide ([HALL-OF-SCIENCE.md](HALL-OF-SCIENCE.md)). Unchanged. |
| General Exhibits | p. 204: orange, turquoise blue, yellow, orange, black and white | leaf 25: blue towers, black halls, orange and yellow bands | **The long rear gallery was flat grey and read as a black slab in shade. It is now orange**, with a black base, a turquoise coping, a yellow line and upright seams (see below). |
| Hall of Religion | p. 205: white | leaf 23 | Already white. |
| Dairy | p. 208: white and silver | leaf 65: "the only structure of the Exposition appearing largely in white" | Already white. |
| Agricultural Building | p. 208: roof silver; east side blue, black, red, white | leaves 64–65 | Roof already silver. **East side now blue, with a black base, a red line and a white band.** |
| Federal Building | p. 209: foundation white, walls blue, dome gold, pylons gold and white | leaf 59 | Already painted to the guide. |
| Hall of States | p. 209: walls white, entrances in the states' colours | leaf 58 | Already painted to the guide. |
| Electrical / Social Science | p. 213: west exterior green, yellow, black, red; four green and two red pylons | leaf 61: red lagoon front, black fluted centre, green reliefs, yellow pylons | Pylons were already green and red. **The four halls facing the lagoon and the court's two west halls are now red**, with black or yellow trim. One west hall is black. The lake side is not described, so it keeps its pale tone. |
| Travel and Transport | p. 221: dome green, base gold, roof silver, red and blue walls | leaf 43 | Painted to the guide, with the dome's shades from a June 1934 colour plate since T-4661 (travel-dome-1933.js; southern-landmarks-1933.js: silver roofs, blue wings, red Great Hall). T-4420 finished its plain faces: the wing ends, the Great Hall's sides and the link now carry the "Transite with steel frame" sheet joints, cream courses, a clerestory band and silver coping (L-1933-tt-ends-4420). |
| Chrysler | p. 223: white and yellow | leaf 38 | White walls unchanged. **Cornice and pilasters of the low halls now yellow.** |
| General Motors | p. 223: gold, red, silver and black | leaves 39, 44: orange-red walls, green tower | **Kept as built (T-4420 decision).** The guide's four colours are already there: gold piers, red bands, silver ribs and black sign grounds on pale walls. The guide's p. 51 photograph shows very pale walls and a mid-toned tower with darker stripes, so the photograph sets the values and the guide the hues. Leaf 39 is an artist's drawing with a teal tower, and green is not one of the guide's colours; the night plate (leaf 44) shows the tower lit red. Both plates are discounted. |
| Home Planning Hall | p. 224: white and orange | leaf 46 | **Walls white, trim orange.** |

The View Book's editors say on PDF p. 11 that some plates are artists' drawings, so the plates fix arrangement and hue more loosely than the guide's words. The hex values are estimates matched to the plates in daylight. Urban's shades were not published as numbers. `renderers/web/js/fair-colours-1933.js` holds the table with each building's source.

## Reconstructed (liberties)

* **General Exhibits' rear wall.** The panorama prints it dark, with upright seams. The guide lists orange twice among the building's colours, and a strong orange prints dark on the period's film, so the rear field is orange. Black would read as the same featureless slab in morning shade. The choice of orange over black, the placement of each colour and the band heights are reconstructed.
* **Flat roofs.** The guide names silver roofs only on Agriculture and Travel and Transport. Other flat roofs had one grey (`#787c78`). They now take one of five tar-and-gravel greys, chosen per building by a hash of its id. The tones are reconstructed.
* **Roof equipment.** Generically drawn flat roofs over 320 m² and at least 4.5 m high carry galvanised mushroom ventilators on a grid of 15–19 m, at most 16 per roof part. Parts over 1,500 m² also get a louvred fan housing. The guide's windowless, mechanically ventilated halls justify the equipment. Its form, count and placement are reconstructed. None is added in the Light detail level.
* The east-side bands on Agriculture, the red, black and yellow split on the Electrical west halls, and the yellow on Chrysler follow the guide's colour names. Their placement on each wall is ours.

## Not yet done

Lettering on the main fronts beyond what is built: T-4420 found no 1933 photograph showing a name on Travel and Transport (guide p. 45, a Keystone stereo and a 1933 postcard checked), so none was added. Lettering on rear and side faces where no photograph shows any. The House of Tomorrow keeps the dark base and ribbon windows of its guide p. 72 photograph. The guide gives it no colour line. The Administration Building's traced blue was kept, not re-matched to a plate.
