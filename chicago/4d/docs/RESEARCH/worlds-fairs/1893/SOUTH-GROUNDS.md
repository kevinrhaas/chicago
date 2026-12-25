# The south grounds: La Rábida, Krupp, Shoe and Leather, the Cliff Dwellers, the Ruins of Yucatan and the Transportation Annex

The walkthrough audit of 2026-12-24 (findings 93-80, 93-82, 93-84, 93-86, 93-87) found these drawn by the shared hall style: an olive stone box with tall sheets of glass for the convent, a curved ashlar wall for the Cliff Dwellers, plain boxes for Krupp and the Leather hall, a bare drum of blocks for the Maya casts, and one flat red lid over the nine acres of the Transportation Annex, on which the elevated railroad's terminal seemed to stand as on a plank deck. T-4616 redraws each from a picture or a description of 1893. No outline in `data/context/1893.json` moves.

## The pictures and the texts

| Source | What it shows or says | Used for |
| --- | --- | --- |
| Arnold and Higinbotham, *Official Views of the World's Columbian Exposition* (`official_views_columbian_1893`), plate 84, "Convent of La Rabida" ([Commons](https://commons.wikimedia.org/wiki/File:Convent_Of_La_Rabida_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_84.jpg)) | The convent from across the inlet: plastered walls two low storeys high, a few small dark openings with plain surrounds, hipped roofs of clay tile, a turret over the roofs. Krupp's gable, lettered "…SCHLAND", and its turret stand behind | The convent's walls, openings, eaves and tile; Krupp's end from a second direction |
| W. B. Conkey Co., *Views of the World's Fair and Midway Plaisance* (1894), the halftone of the convent ([Commons](https://commons.wikimedia.org/wiki/File:Views_of_the_World%27s_fair_and_Midway_plaisance_(1894)_(14595696618).jpg); [book page](https://archive.org/stream/viewsofworldsfai00conk/viewsofworldsfai00conk#page/n83/mode/1up)) | The convent with its square bell tower in two arched stages under a tiled cap, and a low lantern with a pyramid roof | The tower and the lantern |
| *Official Views*, plate 87, "The Krupp Building" ([Commons](https://commons.wikimedia.org/wiki/File:The_Krupp_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_87.jpg)) | Krupp's end toward the convent: a low battlemented range with shields, grouped windows and two arched portals under scrolled gables with eagles; a tall square tower at the lake corner lettered KRUPP under a corbelled crown; the gun hall's arched gable lettered DEUTSCHLAND behind; a slim turret at the other corner. At the left edge, the Shoe and Leather Building's north end and lake side: white, two storeys, pilasters, groups of narrow windows | Krupp's whole front; the Leather hall's walls |
| "In Shoe and Leather Building", the Werner Company's *Columbian Gallery* (1893), Field Museum print GN90799d_CG_153w ([Commons](https://commons.wikimedia.org/wiki/File:Shoe_and_Leather_Building_(3409426011).jpg)) | The interior: a nave open to timber trusses, a gallery down each side, clerestory windows over the galleries | The Leather hall's section: aisles, lean-to roofs, clerestory, nave |
| *Official Views*, plate 90, "The Cliff Dwellers" ([Commons](https://commons.wikimedia.org/wiki/File:The_Cliff_Dwellers_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_90.jpg)) | An artificial rock: a sheer fissured end, a ridge falling away from it, ledges all over, a low cave mouth at its foot, two flagstaffs. The Anthropological Building stands behind the sheer end | That it is a rock and not a building; which end is sheer (north) and which side the cave is on (west) |
| Flinn's official guide (`flinn_1893_official_guide`), [pp. 56–57](https://archive.org/details/officialguidetow00flin/page/56/mode/2up), "Yucatan Ruins" | The outdoor exhibit was portions of six ruins of Labna and Uxmal, among them the Labna portal and the "straight arch" of Uxmal, with two monoliths; cast in staff from papier-mâché moulds of the originals by Edward H. Thompson, the consul to Yucatan | What the "bare cylinder" and its three strips were |
| Frederick Starr, "Anthropology at the World's Fair", *Popular Science Monthly* 43 (1893), p. 612, "Restoration of Maya Ruins. World's Columbian Exposition" ([Commons](https://commons.wikimedia.org/wiki/File:PSM_V43_D630_Restoration_of_maya_ruins_at_the_columbian_exposition.jpg)) | Two of the casts: a plain block wall with a doorway, a heavy moulding, a taller face of stone mosaic above it, broken ends falling away as rubble | The fragments |
| "Cast of Mayan ruins, World's Columbian Exposition exhibit", Field Museum Library ([Commons](https://commons.wikimedia.org/wiki/File:Cast_of_Mayan_ruins,_World%27s_Columbian_Exposition_exhibit_(3795473585).jpg)) | A corbelled arch with the same wall, moulding and mosaic to each side | The arch |
| Rand, McNally & Co., *A Week at the Fair* (1893), the article on the Transportation Building, [pp. 45–47](https://archive.org/details/randmcnallycoswe00chic) | "a triangular annex covering about nine acres, and consisting of one-story buildings sixty-four feet wide, set side by side", with "a railway-track every sixteen feet" | The Annex's roof |
| *Official Views*, plates 85, "The Santa Maria" ([Commons](https://commons.wikimedia.org/wiki/File:The_Santa_Maria_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_85.jpg)), and 86, "The Nina and Pinta" ([Commons](https://commons.wikimedia.org/wiki/File:The_Nina_And_Pinta_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_86.jpg)) | The three caravels at their moorings. No flat board stands on a staff at any stern | Removing the blank red board (finding 93-87) |

No picture read here gives a dimension. Each drawing is scaled against its record's own outline and height.

## What the model draws

- **La Rábida** (`la-rabida-1893.js`, record `la_rabida_convent`). Ranges 3.8 m deep run round the record's 26-point outline under hipped tile roofs with a 7.4 m eave. The ground left inside is the cloister: arcaded bays round a paved court with a planted bed. The record's raised part is the church. The bell tower and the lantern stand at its lake end.
- **Krupp** (`krupp-1893.js`, `krupp_exhibit`). The battlemented range, the two portals, the KRUPP tower set back at the lake corner, the DEUTSCHLAND gable over three glazed bays, the lower hipped roof and chimney between, and slim turrets at the other corners. The tower's roof reaches the record's 23.6 m.
- **Shoe and Leather** (`leather-1893.js`, `leather_exhibit`). Two-storey aisles with pilasters every 5.7 m, four narrow windows a bay on each storey, lean-to roofs, a clerestory, and the nave's gable at the record's 16.1 m.
- **The Cliff Dwellers** (`cliff-dwellers-1893.js`, `cliff_dwellers`). One rock over the two recorded outlines: sheer at the north end, a crest falling south, ledges and clefts, a cave mouth on the west side. It is its own mesh and takes the ground's earth surface, so no masonry joints or sash fall on it.
- **The Ruins of Yucatan** (`yucatan-ruins-1893.js`, `ruins_of_yucatan`). A fragment on each of the three recorded strips (block wall, doorway, moulding, mosaic face, rubble ends) and the arch on a low mound of rubble where the plan has a circle.
- **The Transportation Annex** (`transport-annex-1893.js`, `transportation_annex`). The walls as they were, to a 7.8 m eave, under sheds sixty-four feet wide running east and west side by side, each with its own low gable. The ridges stand at the record's 11.2 m, so nothing rises into the elevated railroad's floor.
- **The caravels** (`naval-1893.js`). The staff and flat board at each stern are gone. The stern lantern stays.

`renderers/web/js/facade-frame-1893.js` is the small kit the new drawers share: a frame along one wall, openings with reveals and round heads, blocks, caps and turned shafts.

## What is not from a picture

Recorded in [LIBERTIES.md](../../../LIBERTIES.md) as `L-1893-la-rabida-4616`, `L-1893-krupp-4616`, `L-1893-leather-4616`, `L-1893-cliff-dwellers-4616`, `L-1893-yucatan-ruins-4616` and `L-1893-transport-annex-4616`.

- Every dimension below a recorded height.
- La Rábida: where the cloister courts lie, the arcade, and the rooms. No plan of the Chicago copy was found. Plate 84 shows weathered plaster with stone surrounds; the model's walls are a cleaner white.
- Krupp: the two long sides and the far end, which repeat the pictured front.
- Shoe and Leather: the south end and the west side, and the ends' doors.
- The Cliff Dwellers: the surface itself. Every ledge and cleft is generated, not surveyed. The colour is a guess from a monochrome plate.
- The ruins: which cast stood on which outline. The guide counts six sections and the plan has four outlines. The mosaic is a pattern in the casts' manner and copies no facade.
- The Annex: the gables' pitch and eave, where the row of sheds starts, and the roofing. No picture of the roof was found.
- The plain flag on a pole south-east of the convent (traced from plate 84 in `honor-details.json`) is left as it was. Its colour is a guess.

## How to check

Stand at 5272 E, −11943 N and look south-east at the convent beside plate 84. Stand at 5332 E, −12052 N and look south-east at Krupp beside plate 87; the Leather hall is beyond it. Stand at 5392 E, −12428 N and look east at the rock beside plate 90. Stand at 5440 E, −12398 N and look north at the ruins. Rise 55 m over 4130 E, −11960 N and look north-east over the Annex's roofs to the elevated terminal.
