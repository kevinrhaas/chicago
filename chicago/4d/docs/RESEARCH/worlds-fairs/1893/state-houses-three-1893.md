# Five state and territorial buildings at Jackson Park, 1893

The [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) supplies the five registered outlines. James W. and Daniel B. Shepp’s *World’s Fair Photographed* (1893) supplies a photograph of each building. The photographs show completed facades. They leave uncertainties in color, depth, the hidden sides and the alignment of entrances. The elevations below combine them with William E. Cameron’s *The World’s Fair* (1893) and John J. Flinn’s *Official Guide* (1893). The links lead to the original scans. The app draws the forms and letters in its district geometry.

## Colorado, site 4

[Shepp, pp. 362–363](https://archive.org/download/sheppsworldsfair00shep_0/page/363.jpg) shows three arches under a rail, two narrow shafts with paired slits and circular recesses, open lanterns and high pointed roofs. [Cameron, p. 500](https://archive.org/details/worldsfairbeingp00will/page/500/mode/1up) places the entrance on the east. He specifies ivory staff, red Spanish tile, a 24-foot balcony, 26-foot eaves and 98-foot towers. The model uses the latter height through the vanes. The opening beneath the balcony is accessible from the Colorado and Michigan walk.

Shepp describes winding stairs. The photograph shows the enclosing walls but conceals the runs. The model fits one straight flight behind each parapet to reach a closed upper door. This leaves both stair mouths accessible from the east. Each flight rises 4.25 m over 26 steps. The winding returns, precise landings and ornament are uncertain.

## Connecticut, site 5

[Shepp, p. 365](https://archive.org/download/sheppsworldsfair00shep_0/page/365.jpg) shows paired tall columns, six broad steps, an upper gallery, balustrades and the curved side windows. [Cameron, pp. 500–501](https://archive.org/details/worldsfairbeingp00will/page/500/mode/2up) describes white weatherboards, five dormers and a central roof deck. The 20.2 by 14.8 m trace is shallower than Cameron’s 72 by 73 feet including the piazza. The model compresses the rear porch and faces the pediment toward New England court. The 0.96 m rise, shutters and stylized shield are interpretations.

## Idaho, site 9

[Shepp, pp. 370–371](https://archive.org/download/sheppsworldsfair00shep_0/page/371.jpg) shows the stone arch, projecting log ends, crossed rails on two levels and a shield in the gable. Shepp records the words “Idaho, the Gem of the Mountains.” The shield shape, line breaks and raised letters are reconstructed. [Cameron, p. 502](https://archive.org/details/worldsfairbeingp00will/page/502/mode/1up) identifies a Swiss chalet with a roof garden. The model puts low planted boxes behind the third floor. Its south front and 12.5 by 22.5 m plan follow the available space beside State avenue. Cameron gives 50 by 80 feet.

## Washington, site 41

[Shepp, pp. 436–437](https://archive.org/download/sheppsworldsfair00shep_0/page/437.jpg) shows stepped logs, plaster panels between upright timbers, three stone arches and the lookout roofs. [Cameron, p. 522](https://archive.org/details/worldsfairbeingp00will/page/522/mode/1up) gives an east entrance, four 96-foot towers at the ends of the central hall and eight feet of rough logs below 22 feet of framing. His 204 by 126 feet comes closer to the roughly 63 by 40 m outline than the 220 by 140 feet in [Flinn, p. 161](https://archive.org/details/officialguidetow00flin/page/161/mode/1up).

The single fir mast stands clear of the entrance. [Shepp, p. 436](https://archive.org/download/sheppsworldsfair00shep_0/page/436.jpg) gives both 175 and 215 feet. We use 215 feet for the pole because that passage also gives its diameter. A small finial sits above it. Cameron gives 228 feet. The precise mast position and tower pennant colors remain estimates.

## Joint Territorial Building, site 1

[Shepp, pp. 426–427](https://archive.org/download/sheppsworldsfair00shep_0/page/427.jpg) shows a long gallery with paired posts, a lower balustrade, roof railings, potted plants and flags. [Flinn, p. 160](https://archive.org/details/officialguidetow00flin/page/160/mode/1up) describes a clubhouse for Arizona, New Mexico and Oklahoma with roof plants from Arizona and New Mexico. Both texts give 120 feet square. The registered cross spans about 20 by 30 m. The model folds the gallery around its east returns and keeps the south door facing the existing short walk. The agave forms, beds, flag patterns and setbacks are conjectural.

## Walking and rendering checks

Run `node tools/test_state_houses_three_1893.mjs` from `chicago/4d`. The test builds each house from its registered trace at both detail levels on the scene heightfield. It checks pickable roofs, nonzero triangle areas, ten wind attachments and 58 tread surfaces. Eleven walks go out and back, including the turns through Colorado’s terrace openings. The isolated group totals 43,522 triangles in Full and 10,643 in Light. The wider district test covers surrounding buildings and the combined stair count.

The three flights can also be checked manually. Positions below are local east and north coordinates in metres. Approach Colorado from the crosswalk to Michigan, turn through the low rail opening and walk toward the tower. For Connecticut, walk northwest from New England court.

| Entrance | First riser | Closed door | Steps |
| --- | --- | --- | --- |
| Colorado south | 4251.09, −10770.55 | 4251.05, −10761.05 | 26 |
| Colorado north | 4250.94, −10736.71 | 4250.98, −10746.21 | 26 |
| Connecticut | 4634.49, −10524.65 | 4630.64, −10520.81 | 6 |
