# Looking through the doors of five exhibition halls

At the Golden Door, look through the right opening for a carriage and a model ship. Follow the lagoon to the Palace of Fine Arts and look between the columns, just off the centre of the stair. In Manufactures the broad aisle leads the eye towards a clock. Entering the buildings on foot remains outside this reconstruction. Visitors stand at the exhibits and come and go through the far openings, as many as the day's crowd indoors at the hour gives (liberty L-1893-hall-visitors-4430, T-4430).

## Evidence and liberties · T-4264

The [Official Guide](https://archive.org/details/officialguidetow00flin) by John J. Flinn, source `flinn_1893_official_guide`, gives the following arrangement. The [exterior comparisons](ELEVATIONS.md) constrain the openings. The [Official Views](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm) show the exhibition year. Neither source establishes which leaves stood open or which exhibits operated on July 1.

| Hall | Evidence for the interior | What the visitor sees |
| --- | --- | --- |
| Manufactures and Liberal Arts | Flinn pp. 92–94 gives a 50 ft central avenue and cross aisle, galleries, showcases and a clock at their intersection. See also plates 6–11. | The 15.24 m aisle stays clear between the case rows. All four main arches have open lower doors. A reduced clock at the far end of each view represents the same distant crossing. Its hands are decorative. |
| Electricity | Flinn pp. 66 and 69–71 places heavy displays on the floor with galleries, roof lights and cable exhibits. Plates 30 and 31 show the tower and displays. | The two transept stairs face reels and a lamp display. Their exact positions and cabinet forms are conjectural. The lamps use pale surfaces without an assumption about power. |
| Fine Arts | Flinn pp. 61–62 places sculpture along the north and south axis, architectural displays along the east and west. | Both axial doors frame pedestal groups. The urn forms stand in for sculpture of unknown identity. The existing stair figure still screens the middle of the south view. |
| Machinery Hall | Flinn pp. 84–86 describes three spans, galleries, steam engines and shaft drive. See plates 22 and 25 for the porticoes. | The two public entrances frame wheels, a belt and overhead shafting. Their arrangement is an interpretation of the machinery class. No maker, speed or running condition is assigned. The north portico also frames [two fire hose reels](HOSE-REEL.md). |
| Transportation | Flinn pp. 109 and 111 locates carriages and saddlery directly to the right of the Golden Door, followed by ship models. Plate 41 shows the door. | A carriage stands to the right with a merchant ship model behind. The central view remains clear. No identification of a particular vessel is implied. |

Each view ends after 14 m, or 25 m in Manufactures. These cutoffs, the apparent distances beyond them, the positions of goods, the spacing of the trusses, the gallery fronts, skylights, colours, floor joints and jamb hardware are conjectural. The same visual cues repeat from opposing entrances. The model does not count inventories or reconstruct the full floor plans. Display glazing and roof lights remain opaque. The walking footprints and the stairs retain their previous limits.

## Review of the seventeen elevations

This is a review of the current geometry and existing photographic controls. Several profiles still require a closer survey. The [White City study](WHITE-CITY.md), the [northern district](NORTH.md) and the [Court survey](HONOR.md) supplement the twelve-hall comparison.

| Elevation | Check and remaining limits |
| --- | --- |
| Administration | Plate 23 and the [dome study](ADMINISTRATION-BUILDING.md) support the ribbed crown, lantern and lower orders. Sculpture and unseen returns remain interpretations. |
| Manufactures | The four large arches keep the upper lights, smaller arches and coffered vaults above the new sightlines. The trusses visible inside describe the gallery edge. The great roof span needs a second measured elevation. |
| Electricity | The south niche and its half dome stay distinct from the new east and west openings. Lantern finishes and flag patterns remain approximate. |
| Agriculture | Jackson’s north front supports the triplet arches and projecting centre. The rear and the depth of the sculpture remain uncertain. |
| Machinery | Plates 22 and 25 support the belfries, paired porches and three roof spans. Roof monitors and corner proportions still need checking. |
| Transportation | Plate 41 supports the stepped Golden Door. The central arches retain their relief and tympanum. The exact colour scheme and cupola returns remain estimates. |
| Mines | Plates 34 and 35 show the crest and deep loggia. The lengths of the side returns and ornamental planting remain uncertain. |
| Horticulture | The dome ribs and greenhouse divisions read in silhouette. The glazing is opaque and needs a separate transparency study. |
| Fine Arts | Plates 59–61 and Jackson’s view constrain the south stair and portico. The gallery view retains the lions and the centre figure. Relief depth and roof ornament remain approximate. |
| Woman’s Building | The lagoon view and transept plate support the loggia openings and terraces. The opposite side repeats the photographed treatment. |
| Fisheries | Plate 53 supports the waterfront group and curved ranges. The conical roofs and supports need additional views at the waterline. |
| Illinois | Plate 47 and Arnold’s view support the dome and pediments. The lantern reads low and the east shore needs its own registration check. |
| Government | Plate 54 and Flinn p. 115 constrain the rectangular iron and glass hall. Flag arrangements, drum openings and landscape colours need further comparison. |
| Choral Hall | [Plate 42 and the lagoon portico](CHORAL-HALL.md) show five recessed bays below a level cornice. The doors stay closed. |
| Forestry | The [bark-column veranda](FORESTRY-VIEWS.md) is open on all four sides. The timber hall behind it remains closed. |
| Peristyle | Plates 12–14 and Flinn pp. 41–42 support the colonnade and chariot. The existing lettering, arch soffits and sculptural silhouettes remain interpretations. |
| Merchant Tailors | [Plate 58 and the private landing](MERCHANT-TAILORS.md) give the six-column porch and waterside stair. The west approach is reconstructed. |

## Verification

Run `node tools/test_hall_interiors_1893.mjs` from `chicago/4d`. It builds all seventeen elevations in Full and Light, checks finite geometry, and picks an interior surface through each of eleven openings from eye height outside the mapped wall. The checks use the buildings in isolation to separate an occluded doorway from a blocked approach. They do not certify access through the surrounding fairgrounds.

## Through the glass · T-4621

The walkthrough audit of 2026-12-24 found that "no building shows anything inside" (finding 93-11). The first round gave the flat windows their sashes; it left the glass itself dark, and the owner asked for that to be fixed on 2026-12-25.

Behind wall glass the view now runs into a space. No geometry is added: the ray from the eye through each pane is followed into a box, and the surface it meets is drawn.

| Where | What shows | What it rests on |
| --- | --- | --- |
| The exhibition halls' wall glass, and the Administration Building's lights | One generic hall: a floor, a far wall with a daylit window in every 7.3 m bay, a roof with a skylight over trusses, and a gallery front on columns one bay in. | Flinn pp. 66, 69–71, 84–86 and 92–94 give galleries and roof lights in Electricity, Machinery and Manufactures. The section, depth and heights are one guess for every hall (liberty L-1893-hall-behind-glass-4621). |
| Hotels, flat buildings, the World's Inn, the university halls | A papered room with a dado, a door, a picture, one piece of furniture, a gas pendant, and a plant at some windows. | No source shows these rooms. The ordinary room of an 1890s hotel or flat (liberty L-1893-rooms-behind-glass-4621). |
| Stands, railway cars, cabins, pier pavilions | A shallow boarded space with the opposite window's daylight in its far wall. | The models are glazed on both sides. |

This view does not match the five interiors above, which are seen through open doors. A hall's windows glow after dark as before, and the glow covers the view. Roof glass is unchanged.

Phones draw the hotel and house windows too. The sashes had been full detail only: they need eight bytes for every vertex of a building that has a window, which at phone detail is 2.8 MB against 246 MB of vertex data in the 1893 scene (measured on 2026-12-25, 390 × 780, light detail: 355,905 vertices on 233 pieces, and the same 1.52 million triangles drawn before and after).

