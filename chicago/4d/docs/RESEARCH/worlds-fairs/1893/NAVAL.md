# The Battleship Illinois and the caravels of Columbus (T-4439)

Built in `renderers/web/js/naval-1893.js`; gate step `tools/test_naval_1893.mjs`; liberty
L-1893-naval-caravels-4439.

## The Illinois: where she lay

- **Rand McNally handbook** (Wade, 1893, ch. IX): the Weather Bureau (F 19) "near the Life-saving
  Station and the Battle-ship"; "To the eastward of the light-house a curved pier extends into the
  lake, and seemingly moored to it ... is the United States Naval exhibit, the line-of-battle ship
  'Illinois' (F 21)"; Grogan's description: "lies in Lake Michigan, at the foot of Fifty-ninth
  Street, apparently afloat, but in reality resting upon a substantial foundation of piling and
  heavy timbers". Its area table: "U. S. Government imitation battle-ship 69.25 x 348". (Grogan's
  own figure is printed "248 feet on load water-line, and 65 feet 3 inches extreme breadth"; the
  table, the Indiana class's 348 ft and every other account agree on 348, so the 248 is read as a
  misprint. The model is 348 ft 11 in x 69 ft 3 in.)
- **Square F 21** by the handbook-square fit in PEOPLES-VILLAGES.md has its centre at
  (5043, -11083); the drawn ship's middle is 51 m north of it, inside the square.
- **The 1892 souvenir map** (A. Zeese & Co., compiled by Hermann Heinze from the Surveys and Grades
  department's plans; Library of Congress, LCCN 2010587004) draws the North Pier running out from the
  inlet's north side and, south of the inlet mouth, a **Naval Pier** from the inlet's south bank
  running south-east, then hooking south; the ship lies inside it, labelled "Naval Exhibit /
  Battle Ship Illinois", bow (the pointed end) to the south-east.
- **Fit.** A crop of the map (full-resolution pixels 6900–8200 x 3150–4050) was fitted by a
  similarity transform to four drawn buildings: Great Britain (778, 122), the light tower (437, 237),
  the life-saving station (318, 265) and the weather bureau (263, 325) in crop pixels. Residuals
  0.5–1.9 m; 0.309 m a pixel, rotated 21.4 degrees. The ship's ends read (775, 355) and (1000, 625):
  (5006.3, -11005.3) and (5101.4, -11057.6), 108.5 m apart against her 106.35 m; she is drawn on that
  middle and heading at her own length. The pier's map line runs about 21 m off her centre line; it
  is drawn alongside her (15.1 m off), since the handbook has her "seemingly moored to it" and the
  plate shows the pier close behind her.
- **Official Views plate 69** is the elevation, taken from the water off her starboard side with the
  pier and its lamps behind her at both ends: what is drawn follows it (see the liberty).

## The caravels: when and where

- **Arrival.** Captain Victor M. Concas's log (via Chicagology, fair064): the Santa Maria dropped
  anchor before the fair on 7 July 1893, 147 days out of Cadiz; 71 ft 3 in long, 25 ft 8 in beam,
  12 ft 5 in depth of hold; thousands came aboard. The handbook: built at Cadiz and Barcelona, the
  Santa Maria for Spain, the Nina and Pinta for the United States; left Cadiz 18 February 1893.
  The Pinta's and the Nina's own days at Chicago were not found; they are drawn from 7 July.
- **Berth.** The handbook: "Near by [La Rabida] are moored the Caravels of Columbus"; Chicagology:
  their mooring was "near what is now La Rabida hospital". Plate 85 shows the Santa Maria at a stone
  quay before a long two-storey front with figures on its parapet and a roofed pier shed at the
  right; plate 86 the Pinta and the Nina stern to stern at a quay, the Agricultural Building's
  arcade and a corner pavilion with its sculpture group behind them. Read as: the Santa Maria at the
  outer edge of the Landing Pier's deck before the Casino on the South Inlet (the shed at the right
  being the Landing Pier's), the two smaller ships at the quay below Agriculture's east front where
  the canal leaves the inlet. The 1892 map does not draw them.
- **Rigs** from the plates: the Santa Maria and the Pinta square on fore and main with a lateen
  mizzen and a round top; the Nina lateen on every mast with no raised bow deck (as a fair visitor's
  account quoted by worldsfairchicago1893.com also says; that page is not cited).

## The Viking's trip

The Viking (T-4398, T-4407) lies south-west of the battleship, as plate 70 shows ("the brick
Battleship Illinois to the north"). Her old loop ran north-east through the battleship's berth; the
new one turns east under her stern and south of the pier's hook, 18 m clear at the nearest
(test_naval_1893), and lake craft at the helm keep off the hull and pier (navalObstacles1893).
