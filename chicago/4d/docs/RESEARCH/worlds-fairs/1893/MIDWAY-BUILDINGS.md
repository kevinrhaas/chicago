# The Midway's buildings: the railway bridge, Venice and Murano, the Persian Palace, the Street in Cairo, the Vienna Café and the Ice Railway's board

The walkthrough audit of 2026-12-24 (findings 93-60 to 93-64, 93-69 and 93-71, ticket T-4618) found a black void under the Illinois Central's bridge over the Midway, a bare slab on thin posts at Woodlawn Avenue, Venice and Murano as a red-brick factory box, blank navy panels on posts round the model Eiffel Tower, Cairo and the Ice Railway, lawn down the middle of the Street in Cairo with flat black arches and a blank grey mosque, and the castle block and the Vienna Café dark and flat. This note records what each was, what the period sources show, and what was changed. `node tools/test_midway_4618.mjs` holds the changes to their rules.

## The pictures and the texts

| Source | What it shows or says | Used for |
| --- | --- | --- |
| Arnold and Higinbotham, *Official Views of the World's Columbian Exposition* (`official_views_columbian_1893`; [Project Gutenberg 22847](https://www.gutenberg.org/ebooks/22847)), plate 98, "The Midway, from Ferris Wheel, looking east" | In the foreground the Woodlawn Avenue viaduct: three bays on slender white posts under a deep white fascia, white wing walls with the stalls OFFICIAL MIDWAY PLAISANCE PHOTOGRAPHS and OFFICIAL CATALOGUES EXPOSITION, and a high plank screen along the roadway. At the far end of the Midway a second pale structure of about five bays | The Woodlawn viaduct, which already follows this plate; the railway's bridge |
| *Official Views*, plate 93, "Blarney Castle, on the Midway" | The gateway and the keep in a mid-grey rough-cast, lettered IRISH VILLAGE and BLARNEY CASTLE, with the cigar stand and awnings before them | The castle block, which already follows this plate |
| *Official Views*, plate 105, "Ferris Wheel, from the west" | The Vienna Café's west front: a timber chalet with a fretted gable, galleries, awnings and two lanterns | The café's hidden walls |
| *Official Views*, plate 103, "A Minaret in the Cairo Street" | The mosque's minaret and the shadowed arches of the street | The Cairo doorways |
| *A Week at the Fair* (Rand McNally, 1893; `week_at_fair_1893`), p. 240 | The Venice-Murano Glass exhibit "is contained in a building in the Italian-Gothic style, richly decorated with glass enamel, and surmounted by the winged lion of St. Mark, the emblem of Venice" | Venice and Murano |
| Flinn, *Official Guide to the World's Columbian Exposition* (`flinn_1893_official_guide`), p. 24 | "Venice-Murano Company. — Glassware exhibit; admission 25 cents." | Venice and Murano's name |
| The parade lantern slide and the procession view read in `CAIRO-DETAIL.md` | The whole width of the street between the house fronts as bare ground | The Cairo street |

## What each fault was

**The railway's bridge over the Midway (93-60).** `fair-rail-1893.js` drew every street bridge of the Illinois Central as a thin dark deck between the two retaining walls. Over the Midway that deck is 34 m long and 29 m wide, so it read as a black void. Plate 98 shows a pale structure of several bays at this end of the Midway. The bridge now has painted plate girders on both faces with stiffeners, floor beams under the deck, a row of posts under a cap beam before each wall, and a bridge seat and corner piers on each wall. The plate's inner bays are not built: the compiled walks and the crowd use the whole width between the walls. The stepped edge the audit saw on the walls is the grain of the shadow map where the deck's shadow crosses a wall at a raking angle. It is not geometry and is not changed here.

**The Woodlawn Avenue viaduct (93-61).** The audit called it a bare slab on thin posts with blank white walls. Plate 98 shows exactly that: slender white posts, a white fascia, white wing walls and two lettered stalls. `woodlawn-viaduct-1893.js` already follows the plate, and it is unchanged.

**Venice and Murano (93-62).** The record had no drawer, so it was a plain gabled hall in the record's red, which the fair's surfaces laid as brick. No photograph was found. It is now built from the guide's sentence (`venice-murano-1893.js`, L-1893-venice-murano-4618).

**The navy panels and the blank grey block (93-63, 93-64).** The panels round the model Eiffel Tower were the Persian Palace's west side lights. They were wound to face into the building, so from the walk the west wall was blank and from inside the lot the lights hung in the air. They now face out, in frames. The "blank grey mosque" seen from the Street in Cairo was the Persian Palace's rear wall, which now repeats the lights. The panel at the Ice Railway was the back of its name board, which is now lettered on both faces.

**The Street in Cairo (93-64).** The compiled walks leave the lane and court as lawn between two paths. `cairo-street-1893.js` lays bare ground over them. The tall doorways were single flat dark shapes. Each now has a pair of panelled leaves folded back against its jambs.

**The castle block and the Vienna Café (93-69, 93-71).** Blarney Castle and the Irish Village gate already follow plate 93 and are unchanged. The café's end and rear walls used the record's tan, which the fair's surfaces coursed as ashlar. They are now a timber brown, with framed windows.

## Limits

No photograph of Venice and Murano, of the Persian Palace's sides or rear, of the Vienna Café's hidden walls or of the railway bridge at close range was found. Each is recorded in `docs/LIBERTIES.md` with what would resolve it. The crowd in the Street in Cairo still keeps to the compiled walks, because the walk layer was not recompiled.
