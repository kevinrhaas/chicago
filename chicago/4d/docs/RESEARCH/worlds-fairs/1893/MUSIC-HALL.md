# Music Hall and the Casino

The matched pair at the two ends of the Peristyle (Charles B. Atwood). Flinn's guide, pp. 41–42, treats the Peristyle, Music Hall and the Casino as one composition and gives the Casino three storeys ([HONOR.md](HONOR.md)). Until T-4615 both were drawn by the shared hall style, a box of tall slot windows under a flat lid (walkthrough audit of 2026-12-24, finding 93-20).

## The photographs

| Picture | What it shows | Used for |
| --- | --- | --- |
| "Music Hall, World's Columbian Exposition", halftone in Frank D. Abbott, *Musical Instruments at the World's Columbian Exposition* (Presto Co.), [p. 258](https://archive.org/stream/musicalinstrumen00abbo#page/258/mode/2up) ([Commons](https://commons.wikimedia.org/wiki/File:Music_Hall_at_the_World%27s_Columbian_Exposition.jpg)) | Music Hall's north side and Court end, from the north-west | The long side: three storeys under one giant Corinthian order, nine bays between two three-bay end pavilions, arched openings below, tall arched windows over balustraded balconies, square attic lights, a modillion cornice, and a balustrade with a figure over each pilaster and obelisks at the pavilions' corners |
| Field Museum Library print GN90799d_CON_014w ([Commons](https://commons.wikimedia.org/wiki/File:Music_Hall_(3573567304).jpg)) | Music Hall from the roof of Manufactures | The Court end's loggia of four columns between two solid bays; the low roof behind the balustrade and its raised lantern with a round end and a band of lights |
| Arnold and Higinbotham, *Official Views of the World's Columbian Exposition* (`official_views_columbian_1893`), plate 16, "A View near the Peristyle" ([Commons](https://commons.wikimedia.org/wiki/File:A_View_Near_The_Peristyle_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_16.jpg)) | The Casino's Court end, close to | Three doors behind the four columns with a hooded window over each; an arched window under a pediment in each flanking bay, one above another; a figure over each column; obelisks at the loggia's edges and in pairs at the corners; three steps |
| The same, plate 27, "View from Electricity Building, looking southeast" ([Commons](https://commons.wikimedia.org/wiki/File:View_From_Electricity_Building--Looking_Southeast_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_27.jpg)) | The Casino's Court end and north side across the Basin | That the Casino repeats Music Hall bay for bay; a pitched roof behind its balustrade |
| The same, plate 13, "Peristyle and Quadriga" ([Commons](https://commons.wikimedia.org/wiki/File:Peristyle_And_Quadriga_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_13.jpg)) | The bridge before the Peristyle's arch from the Court | A staff balustrade with pedestals rises with the bridge's approach beside the arch. The model had a thin metal pipe rail there (finding 93-28); `water-gate-1893.js` now carries the bridge's balustrade down both slopes |

The halftones are small. They settle the arrangement, the count of bays and the kind of opening in each storey. They do not give a dimension.

## What the model draws

`renderers/web/js/music-hall-1893.js` draws both records (`exposition_music_hall`, `exposition_casino`) from the traced footprints in `data/context/1893.json`, which do not move, to a parapet at 23.6 m and roofs at 28.6 m (Music Hall) and 30.3 m (the Casino).

The earlier 21 m parapet was an estimate. In plates 12 and 115 of Official Views both parapets run level with the Peristyle's, whose height is measured, and the same plates show the Casino under a pitched roof with a pediment where Music Hall has its round-ended lantern.

- Long sides: a three-bay pavilion at each end, set forward, and nine bays between giant pilasters. Each bay has an arched ground opening, an arched principal window over a balcony, and a square attic light. The middle three ground bays are doors.
- Court end: a loggia of four columns in antis, 45% of the width, 5 m deep, up three steps, with three doors and three hooded windows behind. Each flanking bay has two arched windows, the upper under a pediment.
- Crown: architrave, frieze, modillion cornice, and a balustrade whose pedestals carry draped figures over the columns and pilasters and obelisks at the corners.
- Roof: a low slope from the parapet to a raised lantern with a round Court end, a band of lights and a hipped lid.

## What is not from a picture

Recorded as `L-1893-music-hall-casino-4615` in [LIBERTIES.md](../../../LIBERTIES.md).

- Every height below the parapet is scaled from the Presto halftone against the parapet's.
- The lake end repeats the Court end and the Peristyle side repeats the north side. No picture read here shows either.
- The Casino's roof follows plates 12, 27 and 115 in outline. Its pediment's filling is not resolved.
- The links carrying the Peristyle's upper works over to each hall. Plates 12 and 115 show them from a distance only.
- The figures are plain draped forms about 3.7 m high. Their subjects are not identified.
- Which openings were doors on the long sides.

## How to check

Stand at 5105 E, −11765 N and look east-north-east at Music Hall's Court end, then compare it with plate 16. Stand north of Music Hall at 5150 E, −11655 N for the long side and compare it with the Presto halftone.
