# T-4196: the 1871 vice districts, the search for period sources

The rule for this ticket: a place may be drawn only where a period source (1860s-1870s) or a
near-period one (Andreas, 1884-86) locates it, and then only as a sign, card or occupancy on an
existing front, with factual text. Nothing resting on modern accounts alone is drawn.

**Outcome: nothing is drawn in this change.** Two of the places are located by period sources
(Conley's Patch by area, Carrie Watson's house by street number), but neither has a front the
scene's card layers can reach (below). The Sands is recorded as an exclusion for 1871. Nothing was
found in a period source for Lou Harper's, the Randolph Street gambling row or Under the Willow.

## Sources tried and what each says

| place | source | what it says | locates it? |
|---|---|---|---|
| Wells Street houses | Colbert and Chamberlin, *Chicago and the Great Conflagration* (1871), about p. 215 | 'the low brothels of Griswold, Quincy, Jackson, and Wells Streets, as well as the more showy haunts of vice on more respectable streets, and the rooms of kept mistresses in the upper stories of business blocks' | street only: no block, number or house |
| Wells Street houses | the same, about p. 229 (an eyewitness) | 'The Armory, the Gas-works, "Conley's Patch," and Wells Street, as far north as Monroe, were all on fire' | no |
| Conley's Patch | Andreas, *History of Chicago* vol. 2 (1885), p. 719 | the fire 'soon attacked another group of low, wooden buildings, known as "Conley's Patch," densely covered with saloons, tumble-down hovels and sheds, and peopled by the lowest class in the city', from a tenement 'about midway between Adams, Monroe, Wells (Fifth Avenue) and Market streets'; 'At about twelve o'clock, the gas works and "Conley's Patch" were on fire' | yes, as an area |
| Conley's Patch | Andreas vol. 2, p. 720 | 'the remaining portion of "Conley's Patch," south of Adams Street' | yes, as an area |
| Conley's Patch | Colbert and Chamberlin, about p. 205 | 'two or three blocks of pine rookeries, known as "Conley's Patch"', 'abodes of squalor and vice' | area |
| Conley's Patch | Chicago Tribune, 1869-1872 (Library of Congress, Chronicling America) | 18 pages name it (e.g. 1869-05-14 p. 4, 1870-11-10 p. 4, 1871-10-11 p. 1, 1871-11-17 p. 4); not read page by page | not read |
| Carrie Watson's | Chicago Tribune, 22 January 1871, p. 4 (LOC sn82014064; read off the page image) | a notice: '... can be recovered by calling at the house of Mrs. CARRIE WATSON, No. 441 South Clark st.' | yes: 441 South Clark |
| Carrie Watson's | Edwards' Chicago directory, 1871 | 'Watson C. V. boardinghouse, 441 Clark' (and 'McKinney Etta, r. 441 Clark') | yes: 441 Clark |
| Carrie Watson's | Chicago Tribune, 24 March 1872, p. 8 | 'A woman of the town named Carrie Watson, who resides on South Clark street ... a fancier of fast horses' | street |
| Lou Harper's | Chronicling America, 1860-1872, 'Lou Harper'; Andreas vols. 1-2; Edwards 1871 | no hit | no |
| Randolph Street gambling row ('Hairtrigger Block') | Chronicling America, 1860-1872, 'Hairtrigger', 'Cap Hyman'; Andreas vols. 1-2; Edwards 1871 | 'Hairtrigger' hits are unrelated; no hit for Hyman | no |
| Under the Willow | Andreas vols. 1-2; Colbert and Chamberlin | no hit; its closing in 1868 is not confirmed by any source read here | no |
| the Sands | Andreas vol. 1 (1884), p. 158, under 1857 | 'April 20, in a moral spasm a mob tore down nine buildings, and burned six others, thereby breaking up, what were termed in the papers the "Dens on the Sands."' | gone by 1871 |
| the Sands | Colbert and Chamberlin, about p. 223 (quoted in Andreas vol. 2) | 'This strip of shore, known as "the Sands," was famous, or, rather, infamous, in years agone, as the locale of numerous low brothels, to which "Long John" Wentworth, when Mayor of the city, gave the coup de grace by allowing them to burn up. Their place had never been fully occupied' | gone by 1871 |

## Why the two located places are not drawn

- **Carrie Watson's house, 441 South Clark Street.** The plan's Clark Street numbering
  (`data/context/1871/street_numbering.json`, inferred from anchors that end near Monroe Street)
  puts No. 441 at about local E 602, N -1899, on the east side just south of Taylor Street,
  outside the burnt district, between two generated rows (`context1871_core_0052_020_n_r00` and
  `context1871_core_0052_019_n_r05`). The number is read 1.2 km past the last anchor, so the
  house could stand a lot or two either way. No layer of the scene can carry a card there today:
  the named-front list (`tools/build_1871_street_walls.py` `BUILDINGS`) reaches only the downtown
  faces; the occupancy layer reads Edwards' classified list, which does not list her house; the
  residents layer places 'r.' entries, and hers has none. A follow-up could add a named front
  there with a card reading, factually: '441 South Clark Street. Edwards' directory of 1871 lists
  C. V. Watson's boarding house here; in March 1872 the Tribune calls Carrie Watson, of South
  Clark Street, "a woman of the town".'
- **Conley's Patch.** It is an area, not a front: the low wooden buildings between Adams, Monroe,
  Wells and Market Streets and south of Adams. It is already a timed place of the fire
  (`data/fire/1871.json`, `conleys_patch`, 00:20 on 9 October). A card for an area of generated
  rows has no layer to stand in.

## Recorded

- `data/exclusions.json`: `the_sands_1871` (scene 1871), gone since 1857.
- Under the Willow is not added there: no source read here supports an entry.
