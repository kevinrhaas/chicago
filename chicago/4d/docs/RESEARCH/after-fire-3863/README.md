# The burnt district in the days after the Great Fire (T-3863)

What the after-the-fire free roam draws, and what each piece rests on. The data is
`data/fire/1871_after.json`; the liberty is `L-1871-after-fire-3863` in `docs/LIBERTIES.md`.

## Read

- **Colbert, Elias, and Everett Chamberlin, *Chicago and the Great Conflagration* (1871)**
  (`colbert_chamberlin_1871_great_conflagration`). The chapter "A Week Without Water", pp. 388-398,
  is the best account of the days after:
  - Tuesday morning: "an occasional puff of smoke"; water carts in the streets; the fire engines
    "playing on the blazing coal heaps along the river"; "their occasional sharp whistle was almost
    the only sound to break the solemn stillness of the morning" (p. 388).
  - Then a "Babel": wagons of every description, crowds, people "bound for the burnt district on a
    tour of curiosity". The streets were passable but strewn with fallen bricks and stones, tin roofing,
    telegraph wires and street-railway rails warped "like huge pot-bails"; the streets stood raised like
    causeways above the lots (p. 389). "The population poured, stopping occasionally to gaze at the
    ruins", greeting one another with "How did you come out of it?" (p. 390). Sightseers from abroad
    came from the day after (p. 391).
  - Special police (1,500 on the West Side, 500 on the East) with pistols and muskets (pp. 391-392);
    the militia on the Tuesday and Wednesday; Sheridan's regulars stationed through the South Division's
    burnt district, "strewn with valuable safes — two or three score to every block" (p. 394).
  - Relic boys digging melted crockery out of the cellars, "about these days" (p. 397).
  - pp. 282-283: at the Tuesday's dawn from Canal Street, "the bright glow of a mile of burning coal — a
    mountain-range of flame along the river", "yellow and mephitic flames which flickered from the
    coal-heaps among the ruins". p. 324: "long before the smoke had cleared away or the cellars stopped
    burning — nearly a week before the great coal heaps ceased to light up the evening sky with a lurid
    glare".
- **Andreas, *History of Chicago*, vol. 3 (1886)** (`andreas_1886_v3`), pp. 61-62: W. D. Kerfoot's
  shanty, 12 by 16 feet, put up on the morning of October 10 on Washington Street between Dearborn and
  Clark, "a few feet from the pavement, in the middle of the street", the ruined walls being too hot to
  build against; in use there until October 19; its board "Kerfoot's Block" and the sign "W. D. Kerfoot.
  Everything gone but wife, children, and energy."; before it "a long board, covered with notices of
  removals". p. 61 also names "broken bricks, the curiously-twisted iron beams, and the scorched, split
  trees". The engraving "First building erected after the fire" is on p. 62
  (`andreas_1886_v3_kerfoot_block`, committed in `data/sources/assets/after_fire_t3863/`).
- **Andreas vol. 2 (1885)** (`andreas_1885_v2`) p. 577 dates the same shanty to the Wednesday morning.
  **The two volumes disagree by a day.** The scene follows vol. 3, the fuller account, and puts the
  shanty up from the Tuesday at nine; the disagreement is in the data's `kerfoot.locator` and the liberty.

## Pictures of the days after (already in the tree)

- The Water Works roofless and the Water Tower standing: `loc_stereo_1s12374_water_works`,
  `loc_stereo_1s12375_water_tower` (reference views under `chicago_water_tower_1871`,
  `chicago_pumping_station_1871`).
- The Tribune building's ruins, walls standing with brick and stone heaped before them: Andreas vol. 2
  p. 492 (`andreas_1885_v2_downtown_plates`).
- St. Michael's church's ruins, a shell over a brick heap and bare trees: Andreas vol. 2 p. 405.
- The O'Leary cottage after the fire: `loc_cph_3b04891_oleary_cottage`.
- T-4150, read 2026-12-11 (Library of Congress, no known restrictions): the Court House's ruins, a
  roofless shell over heaped stone and charred timber (`loc_cph_3b04890_court_house_ruins`); Melander &
  Henderson's view at Washington and LaSalle, one front broken off ragged and one standing to its
  cornice (`loc_cph_3b04876_washington_lasalle_ruins`); P. B. Greene's view of Field and Leiter's, a
  rubble field with iron and lone walls (`loc_cph_3b04887_field_leiter_ruins`). The after-fire roam's
  shells, shares and ground follow them (L-1871-after-fire-ruins-4150).

What they show for the ruins' colour: the masonry walls stand in their own stone or brick tone, smoked
but not black; the windows are dark openings; the ground before them is heaped brick and stone. The
roam's ruins are drawn so (city-fire.js `ash`, fire-ruins.js rubble).

## Places in the scene (reconstructed)

- Kerfoot's shanty: No. 89 Washington (old numbering), odd so north side, read between Dearborn (about
  No. 83) and Clark (about No. 106): local (671.7, -390.6), in the roadway a metre off the north curb
  (Washington Street row `washington_street_0210`, 13 m roadway). Facing south.
- Coal heaps: twelve, 120 m apart, 16 m east of the South Branch's east bank from the main river south
  about a mile, inside the burnt South Division and off every street (`tools/test_after_fire.mjs` holds
  them there).
