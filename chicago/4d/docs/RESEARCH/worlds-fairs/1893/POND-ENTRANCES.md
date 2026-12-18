# Five doorways on North Pond, July 1, 1893

The [American pavilion study](AMERICAS.md) places the stairs and records the source disagreements. T-4333 follows the public walk up three of those stairs. Each doorway now has a floor across the threshold, a pair of recessed jambs and a visible underside to the opening. The wall and the top tread meet at the same line as before.

## Compare from the steps

* **Brazil, west.** Look east from 4551.307, −10921.129. In [Official Views, plate 74](https://www.gutenberg.org/files/22847/22847-h/images/074.jpg), the branches hide much of the doorway. The large central head and the two narrower round heads remain visible. On the left a short balustrade crosses the foot of the window. Full detail gives the columns between the three lights distinct bases and capitals on both floors. Repeating the low railing on the right is an inference.
* **Guatemala, north.** Look south from 4657.109, −10839.686. Trees screen the lower storey in [plate 78](https://www.gutenberg.org/files/22847/22847-h/images/078.jpg). The upper right photograph in the [Field Museum group](https://commons.wikimedia.org/wiki/File:Foreign_Buildings_%283410234960%29.jpg) gives the clearer view of the broad arch set within a rectangular projection beneath the name. Compare the depth along the sides of the arch and the green and gold ornament on the surround.
* **Venezuela, south.** Look north from 4646.241, −10940.026. [Plate 76](https://www.gutenberg.org/files/22847/22847-h/images/076.jpg) shows two tall upper panels above the left doorway and four above the middle one. The [opposite view](https://commons.wikimedia.org/wiki/File:Venezuela_Building_%283572762873%29.jpg) helps establish the width of the right doorway. The modeled side openings match each other. The pointed leaf clusters descend on the four piers between the wreaths and the stepped frames.

## Reconstruction limits

The doors remain closed in the simulation. Plate 76 shows dark openings beneath the upper panels. The photographs do not establish the state of the doors on July 1. The inset depths of 46 cm at Brazil, 62 cm at Guatemala and 41 cm at Venezuela are estimates. The glazed lower leaves, fanlight bars, brass pulls, surface finishes and individual relief patterns are reconstructed. The stairs give access to the landings only. The other mapped walks on the south faces of Brazil and Guatemala do not establish additional entrances.

## Verification

From `chicago/4d` run the following checks.

```sh
node tools/test_pond_entrances_1893.mjs
node tools/test_foreign_pavilions_1893.mjs
python3 tools/check_foreign_approaches_1893.py
```

The doorway test casts rays at the jambs, thresholds, soffits, doors and trim. It checks the district shader's glass, timber and metal assignments and walks up and down to each door in Full and Light. The six buildings in the earlier American pavilion study now total 28,763 triangles in Full and 10,018 in Light. The entrance work adds 1,888 and 574 respectively within the existing district batches.
