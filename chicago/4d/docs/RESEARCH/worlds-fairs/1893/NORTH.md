# North Pond, Wooded Island and the lagoons

See the [photographic comparisons](ELEVATIONS.md) for the rebuilt elevations. The dimensions below describe the initial map records.

The north district covers 90 sites in 211 parts. It includes all 36 numbered entries in the state index plus Illinois, 19 of 20 entries in the foreign index, seven other major halls and 27 smaller sites. A site may combine buildings. For instance, Japan’s Ho-o-den has three buildings and two covered links. The Court of Honor district covers Transportation and the lakeshore Van Houten pavilion (p, H20).

## Reading the plan

The [Union News map](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) distinguishes colored footprints from the larger lots around them. The map uses numbers for the state buildings, uppercase letters for foreign sites and lowercase letters for concessions. The model retains the street angles, detached marks, courts and projecting wings where legible. It simplifies fine projections, stairways and ornamental curves.

The source image measures 5,949 by 4,338 pixels. Its SHA-256 is `64cd826b2e1725576a88a58ed36ed3fb8d7c824f78cc568a5c7b426ea90ef227`. The existing terrain registration in `docs/RESEARCH/worlds-fairs/1893/terrain/field-notes.json` converts full-sheet pixels to local east and north in metres. Its 11 controls give 7.31 m RMS error. The held-out Fine Arts portico axis misses by 2.74 m. Decimal precision lets adjoining parts meet. It does not imply a surveyed location. Pixels on roof volumes, regularized outlines and the clipped Illinois corner describe reconstruction choices.

## Dimensions and profiles

Printed pages in [Flinn’s Official Guide](https://archive.org/details/officialguidetow00flin) are six below the PDF page numbers.

| Buildings | Pages | Interpretation |
| --- | --- | --- |
| Fine Arts | 61–65 | The two galleries rise to 70 feet beneath a 125-foot dome. The map controls the wings because the guide and plan disagree on annex dimensions. |
| Fisheries | 73–76 | Two curved galleries lead to polygonal end halls. The aquarium stood at the east end. Turrets and roof pitch are estimates from the illustration. |
| Horticulture | 79–84 | The 187-foot-wide, 113-foot-high dome rises between two open courts. The long greenhouse strip represents eight houses whose divisions are unclear. |
| Government and Woman’s buildings | 115–124 | The federal dome, corner pavilions, raised entries and skylight follow the illustrated profiles. |
| International sites | 130–145 | The engravings informed the German tower, East India domes, Swedish roof, Spanish tower and other silhouettes. The Japan entry describes the group on Wooded Island. |
| States and territories | 146–162 | California has 50-foot eaves and an 80-foot dome. Illinois has a 200-foot dome, Missouri a 140-foot tower and Pennsylvania a 165-foot profile. The Texas mark is far smaller than the published length. |
| Smaller structures and Choral Hall | 163–166 | The guide describes four entrances and a dome at Choral Hall, the Life-Saving Station lookout, the Children’s Building roof garden and the Service Building offices. |

Except where dimensions are documented, heights, materials, roof positions and colors are estimates. The small white circle by Puck is interpreted as White Star. The four unlettered marks beside the Nicaragua label have uncertain ownership. At Illinois, the northeast corner of the mapped rectangle crosses the pond mask. A diagonal cut keeps the other corners in place with 2.51 m of dry clearance. The water mask also covers the small mark north of the Ho-o-den and the Australian hut on Wooded Island. These and other ambiguous sites are listed in the district’s unresolved entries. Siam has a labeled lot without a colored building outline.

## Checks

The district passed checks for invalid geometry, ground overlaps, unsupported upper parts, water, roads, the Administration Building and all 11 visitor positions. The nearest visitor position was 19.93 m away. Along 13,799 perimeter samples spaced at most 1.25 m apart, the lowest interpolated terrain was 0.48 m above water. The same outlines were checked against the Court of Honor and Midway groups.

Run `node tools/test_north_walk_1893.mjs` from `chicago/4d` to exercise actual walking and building collisions. Both Full and Light walked 1,317.2 m from the Stony Island entrance past the Palace of Fine Arts, around the east end of North Pond and on to North Inlet. The route visits the Jaunt’s North Pond and North Inlet viewpoints without a bridge or a flight.

## Pedestrian surfaces

The [walk survey](../../../../data/traces/fairgrounds/1893/north-walks.json) records 256 lines and areas in local metres before clipping.

The Union News map places the northern gate at 56th Street. This trace links the 57th, 59th, 60th and 62nd Street approaches to courts and building fronts. The two enclosed Horticulture gardens have their own center walks.

The 1893 Union News plan supplies the street openings, open court shapes, spaces between colored footprints, curved gallery approaches, Wooded Island loops and Rose Garden grid. Use the registered Jackson Park transform and the same 5,949 by 4,338 image as the building outlines.

The centerlines interpolate between those readings. Widths, surface treatment, subdivisions of large courts, short door connections and adjustments around the current water mask are estimates. The 57th Street, Stony Island, Wooded Island, North Pond and North Inlet walks include the scene’s visitor positions.

The surface treatment stops at shorelines. Paths facing one another across water mark approaches to bridges drawn on the plan. The [crossing study](BRIDGES.md) joins eight pairs of approaches with distinct walkable decks. The southern span runs over the partly submerged site near Hunters’ Camp. The hut remains unplaced.

The north district joins the Midway at Stony Island. The walks between Choral Hall and Transportation, and between the Government Building and Manufactures, meet those of the Court of Honor district.

The North Pond promenade passes between the Fine Arts portico and the water. Its paving follows the sloping banks there and along the two shore approaches. The reconstruction leaves at least 2.5 m to the water edge.

## Period views and planting

The [placement register](../../../../data/traces/fairgrounds/1893/north-details.json) lists 599 items. Each entry points to its reference by index, starting at zero.

- [Avenue of State Buildings, Official Views of the World’s Columbian Exposition, plate 63](https://commons.wikimedia.org/wiki/File:Avenue_Of_State_Buildings_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_63.jpg) — Looking along the avenue with the Louisiana sign at left and Fine Arts dome at right. Tall dark single lamps have flared bases and broad caps, in repeated pairs near the walk edges. Tree trunks line clipped lawns. High flagpoles, small urns and pointed canvas booths alternate with open stretches.

- [Massachusetts State Building, J. F. Jarvis stereograph](https://www.loc.gov/pictures/item/2022654077/) — The Massachusetts frontage has young upright trees, an open lawn and a tall capped lamp at the walk. The picture shows bare branches. The July scene uses foliage.

- [William Henry Jackson, View of North Lagoon, Art Palace and State Buildings, 1893](https://commons.wikimedia.org/wiki/File:View_of_North_Lagoon%2C_Art_Palace_and_State_Buildings%2C_William_Henry_Jackson%2C_1893.jpg) — The pond side of Fine Arts has a low pale parapet, evenly spaced dark lamp posts, monumental steps, statuary and a tall flag set well to the side. Across the approach, state houses stand behind groups of trees and more flags.

- [Palace of Fine Arts at the World’s Columbian Exposition, 1893](https://www.loc.gov/pictures/item/2021654160/) — Low irregular twiggy shrubs frame the near bank. The opposite bank has slender trees at the end of the palace, with the colonnade and its central projecting portico left open.

- [North entrance to Fisheries, 1893](https://www.loc.gov/pictures/item/2016650685/) — Two light pointed canopy stands flank the central entry. The left has a dark counter and the right has open sides over seats. A bench and a low planted plot sit to the right. A tree frames the left edge and flags rise above the towers.

- [Fisheries with three photographers, 1893](https://www.loc.gov/pictures/item/90710626/) — Looking from a clearing toward Fisheries. A tall spreading broadleaf tree stands at left above clumps of shrubs. A low gap in the bank vegetation frames the bridge and the hall.

- [Wooded Island Near Horticultural Building, Official Views, plate 57](https://commons.wikimedia.org/wiki/File:Wooded_Island_Near_Horticultural_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_57.jpg) — Broadleaf canopies and tall banks of shrubs flank the Japanese buildings. Fine low growth runs close to the water below the rooflines. The glass dome is still visible above the groves.

- [Woman’s Building, Chicago, 1893](https://www.loc.gov/pictures/item/2018662033/) — The lagoon side has two pale peaked canopies framing the central front, tall dark single lamps and dense vegetation against a low waterside railing. A row of potted plants borders the landing.

- [Woman’s Building, west entrance, stereograph published 1894](https://www.loc.gov/pictures/item/91793214/) — The broad flight of steps is open at its center, with a lamp on the right against the arches. The publication date is later than the scene date.

- [View southeast from the roof of the Woman’s Building, 1893](https://www.loc.gov/pictures/item/97508432/) — At left the Japanese roofs nestle in dense foliage. The upper canopy extends well down Wooded Island. Near the round building to the right a small pointed canopy stands by a busy bank.

- [Brazil, Sweden, Café de la Marine and Fisheries, Official Views, plate 46](https://commons.wikimedia.org/wiki/File:Brazil--Sweden--Cafe_De_La_Marine--Fisheries_Looking_East_From_Woman%27S_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_46.jpg) — The view east from the Woman’s Building shows trees in front of Brazil and along the banks, alternating with dark lamp posts and light canopies. The bridge approaches are open. Flags punctuate the rooflines.

- [Illinois Building, lagoon and gondola, stereograph dated 1893–94](https://www.loc.gov/pictures/item/2017651051/) — Rounded trees frame the bridge landing and partially screen the lower Illinois façade. Its high dome remains visible above the trees.

- [United States Government Building, J. F. Jarvis stereograph](https://www.loc.gov/pictures/item/2022654100/) — A low open grassy margin, rounded shrubs and a taller young tree frame the opposite domed building. There are gaps between the distinct shrub clumps.

- [Canadian Government Building, J. F. Jarvis stereograph](https://www.loc.gov/pictures/item/2022654069/) — The foreground shows an ornate capped single lamp beside a broad open walk. Flagpoles appear against and above the pavilion. Low dark hedges border its lawn, with open space around a raised sculpture.

- [William Henry Jackson, East Entrance, Horticultural Building, 1893](https://commons.wikimedia.org/wiki/File:Horticultural_Building%2C_East_Entrance%2C_William_Henry_Jackson%2C_1893.jpg) — The approach to the elaborately sculpted entrance is open pavement. Urn profiles crown projecting stonework. The scene keeps the center clear and interprets the urns at ground level.

- [John J. Flinn, Official Guide to the World’s Columbian Exposition, 1893](https://archive.org/details/officialguidetow00flin) — Printed pages 81–82, PDF pages 87–88. The text describes groves, shrub clumps, winding paths and acres of flowers on Wooded Island. The July outdoor schedule lists lilies, sweet peas, tea roses, clematis, annuals and herbaceous plants. This is a planting program, not a dated photograph.

The 1893 Union News plan sets the garden, avenue and entrance locations. The Rose Garden rectangle is marked there. The photographs supply arrangements and proportions, not a census of lamps, trees or vendors. Geometries and heights are estimates within the registered walk and building layout.

The state avenue lamp and lawn arrangement extends to nearby entrances and secondary streets. The repeated peaked stands follow the Fisheries and Woman’s Building views. Benches were grouped near gathering places. Some poles represent flags seen high on roofs, shifted to freestanding positions beside the same buildings.

The broadleaf forms describe silhouette only. No identification of individual tree species was attempted. Flower groups interpret the July horticultural schedule and the mapped rose garden. Their colors, the metal finishes, flags, canvas colors and bed divisions are estimates from monochrome images and the guide.

The island foliage is densest beside the Japanese group and the two long banks. Lower groups and open areas keep views across the lagoon and room by the garden paths. The lamp rows leave the central passages open. These positions do not establish the location of a particular pole, vendor, planting or seat.

The striped flag motif interprets the large U.S. flags in the avenue and Fine Arts views. Those on nearby poles are extrapolated. The short pale railings at Fine Arts and the Woman’s Building use a repeated baluster profile to approximate the distant pale parapets and railings. Their lengths adapt to the reconstructed bank and terrace levels.

## Fish and Fisheries Building exterior

The [1893 north entrance photograph](https://www.loc.gov/pictures/item/2016650685/) guides the three recessed arches, paired shafts, peaked gable, patterned tower bands and two canopy stands. [Flinn’s Official Guide, pp. 73–75](https://archive.org/details/officialguidetow00flin/page/73/mode/2up) describes the paired entrance pavilions, glazed Spanish tiles, four upper turrets, lantern and curved connecting galleries. [Official Views, plate 46](https://commons.wikimedia.org/wiki/File:Brazil--Sweden--Cafe_De_La_Marine--Fisheries_Looking_East_From_Woman%27S_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_46.jpg) helps place the stepped roofs and end halls. The model mirrors the entrance on the south and estimates proportions, window spacing, colours and relief within the registered footprint and height limits. The openings suggest depth without interiors. Marine sculpture is omitted, and Light mode simplifies the arches and ornament.
