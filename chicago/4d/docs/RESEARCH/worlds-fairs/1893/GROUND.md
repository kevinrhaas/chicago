# The 1893 ground: walk surfaces, lagoon banks, Wooded Island and Woodlawn lots

T-4417. Kevin, 2026-12-18: "Plain ground. Big square stone tiles cover nearly every walk, the lagoon banks are bare, Wooded Island is sparse, and Woodlawn is box houses standing on open grass."

## Walk surfaces

[H. N. Higinbotham, Report of the President](https://archive.org/details/reportofpresiden00worluoft/page/n215/mode/1up), in the table of grounds, gives "Roads and walks (beach, brick, asphalt, plank, macadam)" as 11,146,184 sq ft, 255.88 acres. On [leaf 200](https://archive.org/details/reportofpresiden00worluoft/page/n200/mode/1up) he says that in spring "the macadam roads which were just being completed were liable to be cut up and destroyed by the heavy teaming, as they were suitable only for pedestrians and light traffic", so broad tires were required. Neither page says which walk had which material. Official Views plates 15, 23 and 26 show the courts and terraces as broad, smooth, pale surfaces without slab joints.

The model reads them as follows (L-1893-walk-surfaces-4417):

| Surveyed kind | Surface | Why |
| --- | --- | --- |
| court, terrace | sheet asphalt, swept and sanded, a few darker patches | smooth jointless surfaces in the Court of Honor plates |
| promenade | macadam, pale crushed limestone | Higinbotham's "macadam roads ... suitable only for pedestrians" |
| path, building aprons | gravel | the island's "sinuous walks" (Flinn, p. 81) |
| Midway, every kind | macadam | the Midway photographs show one dusty spine |
| gutter border | brick | Higinbotham's list |
| sidewalks outside the fence | plank, laid across the walk | Higinbotham's list; the Stony Island survey's plank walk |

`tools/fair_walks.py` writes the surfaces; `renderers/web/js/fair-paving-1893.js` draws them. Where two walks meet at an angle, a 2.4 m closing of the paved area finds the inside corner, and that corner is drawn as trodden earth that fades ragged into the turf (`worn`). Corners larger than 22 m² or longer than 9.5 m are lawns between walks and stay green.

T-4621 (the walkthrough audit of 2026-12-24, finding 93-07: "plaza paving is featureless near-white, with no joints, gravel or wear; the Midway is plain sand"). The surfaces above stay as they are and still have no joints (the complaint of T-4417 was against joints). What was missing was scale and use. Each surface now shows its aggregate at its own size when seen from standing height (sand on the asphalt, gravel, broken stone of about 22 mm on the macadam), and the ground is darker and smoother in drifts where the crowd is thickest: the four places where `fair-throng-1893.js` puts more people than the fair at large. The Midway's roadway and the streets are not fair walks (`context:fair:midway`, `context:fair:streets`, drawn by `fair-photo-1893.js` as dirt); they take the macadam's stones and the same tread. No source found here gives the stone's size, the place of the wear, or the Midway roadway's surface during the fair; all three are liberty L-1893-paving-tread-4621.

## Lagoon banks and Wooded Island

Olmsted's 1893 report to the American Institute of Architects ([transcribed here](https://worldsfairchicago1893.com/2020/04/26/frederick-law-olmsteds-report-to-the-american-institute-of-architects/)) planned shores of "willows, chiefly of the shrubby sorts, but in large variety" and "herbaceous, bog and water-side plants, principally such as are commonly known with us as flags, cat-tails, rushes", and reports: "Altogether, we have planted on the shores of the lagoons one hundred thousand small willows". Only Wooded Island's shore had them in the model. `lagoon_banks` in `tools/fair_island_1893.py` now plants the natural banks of North Pond, the Lagoon and South Pond in irregular runs with open water between, clear of walks, bridges, landings, buildings and visitor stops. The Grand Basin, the canals and the lake keep their formal or open edges. Since T-4612 the Grand Basin stands in a masonry wall with a paved terrace and landing steps, and every earth bank has muddy shallows where the bed shows through the first half metre of water (GRAND-BASIN.md, "The embankment" and "Water"). `island_groves` thickens the island's groves and understory with its own seed, outside the view lines and beds (L-1893-lagoon-banks-4417). T-4429 raised it so the crowns cover about half the island (21% after T-4417, 53% now, about 810 trees, crown radius taken as 0.35 of the height), since the plates show the island as a mass of foliage with glades; the island bridges stay clear by the island test's own spread rule (L-1893-island-woods-4429).

## State-building grounds and North Pond

The north end of the fairground was the part of Jackson Park already improved before the fair: the Chicago Park District's 1995 Jackson Park assessment (Julia Sniderman Bachrach, [TCLF copy](https://tclf.org/sites/default/files/atoms/files/TCLF_CPD_1995_Jackson%20Park_Assessment.pdf)) records graded lawns and planted trees there from the late 1870s. The Official Views plates show it in 1893 with full-grown trees: plate 62 (tall trees on the North Pond bank), plate 63 (the Avenue of State Buildings between mature rows) and plate 64 (the New York Building among trees and lawn) ([Project Gutenberg 22847](https://gutenberg.org/cache/epub/22847/pg22847-images.html)). The model had only scattered young trees there. `north_park_trees` in `tools/fair_island_1893.py` (T-4432) adds elm rows 15 to 21 m tall along both sides of the broad avenues, taller trees 4 to 8 m back from the North Pond and lagoon banks, and groups of park trees on the lawns, all clear of walks, water, buildings, the Intramural line and its walks, and visitor stops (about 320 elms and 235 other trees). Places, heights and species are reconstructed (L-1893-north-park-trees-4432).

## Woodlawn and Hyde Park lots

The houses already stand on the 1895 Sanborn lots. `lot_dressing` in `tools/fair_neighbors_1893.py` gives each dwelling a picket fence at the sidewalk (an iron railing at the brick flats), cut where the front walk, a wall, a tree or a lane meets it, a board fence down one side to the back, a bare kitchen dooryard, and sometimes a back-yard tree or a pair of shrubs at the front corners. `renderers/web/js/woodlawn-fences-1893.js` draws the fences as instanced bays. Sidewalks and front walks are plank; service lanes and dooryards are earth (L-1893-woodlawn-lots-4417). The fair fence, gates and the streets with no buildings yet belong to T-4408.

Official Views plate 4 (looking northwest from the Liberal Arts roof) shows the houses beyond the fair standing under a continuous canopy, and plate 98 (east along the Midway from the Ferris Wheel) shows trees along the Woodlawn streets beside the Illinois Central ([Project Gutenberg 22847](https://gutenberg.org/cache/epub/22847/pg22847-images.html)). The lots had only scattered yard trees, so the streets read as houses on open grass. `street_rows` in `tools/fair_neighbors_1893.py` (T-4443) gives each dwelling with a front yard of at least 2.2 m a street tree about a metre inside its front fence at the lot line, so the trees run in rows along the walks: 10.5 to 16.5 m north of the Midway, where the Hyde Park streets are older, and 7 to 11.5 m in Woodlawn, built up mostly in the late 1880s. The fences are cut round them. Places, heights and species are reconstructed (L-1893-street-trees-4443).

## Checks

`node tools/test_fair_paving.mjs` (surfaces, joints, worn rim), `node tools/test_surfaces_4621.mjs` (stones, tread and where it lies), `node tools/test_wooded_island_1893.mjs`, `python3 tools/test_woodlawn_lots_1893.py` (every front walk still paved, lanes open), and `python3 tools/build_fair_context_1893.py --check`.
