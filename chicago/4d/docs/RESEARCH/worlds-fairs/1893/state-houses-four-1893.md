# Seven state buildings on the north grounds, 1893

[Union News](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) gives the numbered locations and plan outlines. For each house, James W. and Daniel B. Shepp’s *World’s Fair Photographed* (1893) gives an exterior view. The volume credits the photographs to the World’s Columbian Exposition. These published photographs are in the public domain in the United States. The links below lead to the original plates. Each caption starts one page earlier. Additional accounts come from William E. Cameron’s *The World’s Fair* and John J. Flinn’s *Official Guide*, both published in 1893.

The models keep the surveyed outlines, including the two parts at Iowa. They interpret the rooflines, window divisions and entrance recesses from the photographs. Exact roof pitches, heights other than the Maine lantern, flag colors, lettering styles, rear elevations and stair dimensions remain estimates. The approaches connect to the existing walks. Their precise bends and widths are inferred.

## Arkansas, site 2

[Shepp, p. 349](https://archive.org/download/sheppsworldsfair00shep_0/page/349.jpg) shows an arcaded veranda with a rail above it and a smaller balcony on the return. [Flinn, p. 147](https://archive.org/details/officialguidetow00flin/page/147/mode/1up) describes the full-width curve and elliptical entrance. [Cameron, p. 496](https://archive.org/details/worldsfairbeingp00will/page/496/mode/1up) describes pale plaster and staff, a 66 by 92 foot plan and a dome lighting the rotunda. The plan here is about 25 by 14 m, so the model shortens the depth and keeps the dome low behind the parapet.

## Delaware, site 6

[Shepp, p. 367](https://archive.org/download/sheppsworldsfair00shep_0/page/367.jpg) shows a central porch under two smaller gables and one broad roof, paired posts, a diamond in the gable and a transverse ridge. [Cameron, p. 501](https://archive.org/details/worldsfairbeingp00will/page/501/mode/1up) gives 58 by 60 feet and native woods. The model treats the projecting edges of the larger plan as verandas. The north stairs face the walk to Maryland.

## Iowa, site 11

[Shepp, p. 383](https://archive.org/download/sheppsworldsfair00shep_0/page/383.jpg) shows conical roofs above glazed turrets, open columns below, a long low hall and three arches beneath a small sign. The reconstruction follows [Cameron, p. 505](https://archive.org/details/worldsfairbeingp00will/page/505/mode/1up) in joining a two-story west house of wood and staff, 60 by 120 feet, to the older granite Jackson Park Shelter, 77 by 123 feet. The shelter held a Corn Palace exhibit. [Flinn, pp. 153–154](https://archive.org/details/officialguidetow00flin/page/153/mode/2up) describes a miniature capitol. The visible exterior takes priority here. The model leaves the arcade approach at grade and the east turret passages open between posts.

## Kansas, site 12

[Shepp, p. 385](https://archive.org/download/sheppsworldsfair00shep_0/page/385.jpg) shows horizontal courses, the great entrance arch, a smaller stair around the corner and a cupola on the left. [Flinn, pp. 154–155](https://archive.org/details/officialguidetow00flin/page/154/mode/2up) calls the design cruciform. [Cameron, p. 506](https://archive.org/details/worldsfairbeingp00will/page/506/mode/1up) describes an irregular plan and an elliptical glass dome. The model places a shallow glazed roof behind the parapet. The long edge of the plan faces southeast, slightly east of Cameron’s south entrance.

## Kentucky, site 13

[Shepp, pp. 386–387](https://archive.org/download/sheppsworldsfair00shep_0/page/387.jpg) gives a cream exterior and dull green entry roof. The photograph shows a columned portico, crisscross glazing, tall windows and a curved side porch. [Flinn, p. 155](https://archive.org/details/officialguidetow00flin/page/155/mode/1up) describes a colonial mansion. [Cameron, p. 506](https://archive.org/details/worldsfairbeingp00will/page/506/mode/1up) says only the foundations were in place at opening. The date this finished exterior appeared is uncertain for the scene’s July setting. The exact location of the freestanding Boone statue remains unresolved.

## Louisiana, site 8

[Shepp, p. 389](https://archive.org/download/sheppsworldsfair00shep_0/page/389.jpg) shows two galleries, a sign at the upper rail, slender upper posts and dormers above a deep eave. [Flinn, p. 155](https://archive.org/details/officialguidetow00flin/page/155/mode/1up) and [Cameron, p. 506](https://archive.org/details/worldsfairbeingp00will/page/506/mode/1up) describe a plantation house with broad corridors and large doors. The wider end of the plan supports the north gallery. The dome visible in the background belongs to a different building. Both entrances meet the ground at grade.

## Maine, site 15

[Shepp, pp. 390–391](https://archive.org/download/sheppsworldsfair00shep_0/page/391.jpg) shows a varied granite base, three pointed arches, the state name on the frieze and a slate roof. [Flinn, p. 155](https://archive.org/details/officialguidetow00flin/page/155/mode/1up) records the state’s supply of materials. [Cameron, pp. 506–507](https://archive.org/details/worldsfairbeingp00will/page/506/mode/2up) gives an octagonal base, four loggias, four smaller towers, a southeast entrance and a lantern reaching 86 feet. The lantern cap reaches 26.2128 m with a flag mast above. Cameron’s projecting boat prow is hard to identify in the photograph and remains unresolved.

## Checks

Run `node tools/test_state_houses_four_1893.mjs` from `chicago/4d`. The test builds each house in isolation at both levels of detail using the actual terrain and named routes. It checks all seven pick targets, finite geometry, nonzero triangle areas, ten wind attachments and every tread surface. Twelve routes run out and back with the walker, including both Kansas stairs and the path past Iowa’s east turrets. The group totals 36,602 triangles in Full and 7,998 in Light.

For a manual check, approach the first riser from the named walk and continue to the door, then turn and descend. Positions below are local east and north in metres.

| Walk | First riser | Closed door | Steps |
| --- | --- | --- | --- |
| Arkansas steps | 4340.54, −10537.55 | 4343.17, −10533.25 | 4 |
| Delaware and Maryland | 4533.91, −10515.36 | 4533.96, −10523.16 | 6 |
| Kansas pavilion | 4330.79, −10488.51 | 4329.50, −10486.95 | 4 |
| Kansas side stairs | 4301.49, −10491.29 | 4303.31, −10489.79 | 5 |
| Kentucky approach | 4398.87, −10483.90 | 4398.90, −10487.96 | 4 |
| Maine entrance | 4663.47, −10584.63 | 4662.56, −10582.45 | 5 |
