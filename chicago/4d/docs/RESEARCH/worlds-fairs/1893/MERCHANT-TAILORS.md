# Merchant Tailors’ Exhibit at North Pond

T-4467 · Jackson Park, 1893

## The two approaches

[Union News, mark dd](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) places a rectangular body between two narrower projections. In the [registered trace](../../../../data/traces/fairgrounds/1893/north.json), the east projection ends at column 3557, only five pixels from the channel edge near column 3562. The west end at 3514 meets the approach from the Illinois crescent. The two inscriptions in [Official Views, plate 58](https://www.gutenberg.org/files/22847/22847-h/images/058.jpg) identify a private landing. I place the photographed stair on the east. The bridge pavement to the north and south stays separate, and no public boat stop is inferred here.

[Flinn, printed page 165](https://archive.org/download/officialguidetow00flin/page/165.jpg) calls the building 55 feet square with a portico. The mapped central body spans about 16.08 by 18.90 m against 16.76 m in the guide. The model keeps the registered plan. The bowed sides follow the curve visible to the left in the photograph. Their 1.82 m projection and the symmetry of the return beyond the trees are estimates.

## Reading the photograph

The water front has six Ionic shafts, two groups of three parapet openings, a gridded light on each side beneath a small pediment, crossed bars above the entrance, a larger pediment and a shallow dome behind. The fascia reads MERCHANT TAILORS. PRIVATE LANDING appears twice, directly below the seating rails. The two seating groups, fine fluting and grille bars are shown in Full. The number and design of the chairs remain uncertain.

I read fifteen risers, the lowest six spreading out toward the water. The actual number at the waterline is uncertain. The porch stands 1.38 m above the highest ground sample on the plan. The boards descend along the existing bank, compressing the final approach to the water. The photograph shows less exposed bank in front of the stair. The west portico, its four columns and eight steps, the doors, room depth, crest profile, staff heights and all colors are inferred. The photograph does not date the furniture to July 1.

## Comparing the elevation

The [1093 × 763 scan](https://www.gutenberg.org/files/22847/22847-h/images/058_25.jpg) is the control. Coordinates below are pixels from the upper left. The first row reads the scroll centers and the second the foot of each shaft.

| Feature | Horizontal readings | Vertical readings |
| --- | --- | --- |
| Capitals | 304, 371, 442, 518, 592, 669 | about 252 |
| Bases | 305, 369, 439, 516, 593, 668 | about 429 |
| Large pediment, left, apex and right | 278, 482, 687 | 205, 134, 200 |
| Ends of high parapet | 196, 861 | 181, 168 |
| Small pediment sills | 261, 785 | 315, 314 |
| Two landing walls, outer then inner corners | 234, 669, 346, 551 | 428, 430, 431, 431 |
| Flared toe and dome cap | 262, 598, 581 | 553, 559, 114 |

A perspective fit to these 26 hand readings places the eye near E 4512.78, N −10967.63, height 4.98 m in scene coordinates. Use a centered lens of 1076 pixels, vertical field of view 39.04°, bearing 253.94° and pitch −1.10°. This is a comparison camera over the channel. Keep the visitor approach on land.

I compared Full and Light renders of the isolated building against the plate. The estimated root mean square distance across the 26 points fell from 14.2 to 12.5 pixels after lifting the dome, widening the stair and lowering the pediment apex. The pillar row is closer than the outer silhouette. The right parapet still projects about 22 pixels high, the near curve on the left is largely hidden in this fit and the landing depth is uncertain. The image does not establish the camera distance or the grade independently.

## Walking checks

Run from the 4D directory.

```sh
node tools/test_merchant_tailors_1893.mjs
node tools/test_fair_crossings_1893.mjs
```

The first test counts the water-side shafts against the actual mesh, checks the clearance of both bridge corridors and walks the western approach in both directions. It compares the 23 tread surfaces with their collision decks in Full and Light, walks from the bank and path to the two closed doors and returns to grade. The second checks the bridge and approach network in the full scene.
