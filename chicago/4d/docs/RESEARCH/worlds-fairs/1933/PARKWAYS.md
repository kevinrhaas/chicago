# Prairie Avenue, East 21st and Calumet on July 1, 1933

The [1904 street-tree study](../../prairie_1904_street_trees.md) draws on the shaded avenue published in *Picturesque Chicago* in 1892. Reusing all of those trees would obscure how much this neighborhood changed as printing plants replaced houses. The 1933 model keeps the long sightline by Keith and Glessner and suggests seven isolated deciduous trees farther south.

## Photographic evidence

* The oblique [Donnelley aerial](https://chicagology.com/chicagostreets/prairieavenue/), dated **1935** by Chicagology, looks northwest over the printing works. Around East 21st, scattered crowns interrupt runs of open lots and roofs. This later view guides canopy density only.
* [Earl H. Reed’s 1941–42 survey](https://artic.contentdm.oclc.org/digital/collection/mqc/id/65672) looks north from about 1820 Prairie. The verge by a pole is patchy and the avenue largely open. The reconstruction borrows that grass texture without backdating the later demolitions.
* Undated views of [1905 Prairie](https://chicagology.com/chicagostreets/prairieavenue/1905prairie/) during its school years and [2115 Prairie](https://chicagology.com/chicagostreets/prairieavenue/2115prairie/) show woody planting behind the fence and slender bare trees at the frontage, respectively. Neither dates an individual tree to the fair.

## Placement and checks

[The generator](../../../../tools/parkway_1933.py) selects two Prairie, three East 21st and two Calumet positions from the [1904 model](../../../../data/street_trees/1904.json). It keeps distances along each street and shifts the trunks from 6.6 m to 8.25 m off the street axis, beyond the full 1.9 m public walk. The locations, survival, heights of 7.1–11.7 m and grass patches are estimates. Species remain unspecified.

Run `node tools/test_prairie_verges_1933.mjs` from the 4D directory after regenerating the context. It checks both detail levels against the terrain, sidewalks, house approaches and parking, including the new connection at 2120 Prairie.
