# House lot fences and paths, 1871

T-4388 uses the existing lot boundaries and openings in `data/lots/1871.json`.
The added posts and gates belong to the lots beyond the fixed detail rings.
The house fronts keep their own fences within those rings.

## What the photographs show

* [P. B. Greene, George F. Rumsey's residence, 1871, Newberry 1684](../../../data/sources/greene_1871_george_f_rumsey_house_stereo.json).
  Across [the foreground](../../../data/sources/assets/landmarks_1871_t3955/greene_1871_george_f_rumsey_house.jpg)
  the close uprights rise a little above the rail and meet a continuous low
  base. That base and its lighter top edge now carry across the picket runs.
* [Melander & Henderson, no. 51, 1871, Library of Congress 3b04902](../../../data/sources/loc_cph_3b04902_ogden_house.json).
  [The iron fence in the foreground](../../../data/sources/assets/landmarks_1871_t3689/loc_3b04902_ogden_house_left.jpg)
  has a level handrail over tall loops that interlace near their feet.
  Heavier posts stand at intervals. The camera looks through the intervening
  ruins towards the Ogden house. The fence's ownership is uncertain.
  The drawing repeats the loop in the existing iron cutout and gives
  the coping a separate upper course at close range.
* [J. Mountford, O'Leary cottages, 1871, Library of Congress 3b04891](../../../data/sources/loc_cph_3b04891_oleary_cottage.json).
  At [the left of the view](../../../data/sources/assets/landmarks_1871_t3689/loc_3b04891_oleary_cottage_right.jpg)
  two rails read across the upright boundary boards. The plank walk
  is visible to the right. The model emphasizes the vertical board edges
  and fits whole cross-planks to the length of each front walk.

The two survivor views are post-fire evidence for surviving details. None of
these photographs identifies the boundaries of individual generated lots.
Their materials, colours, wear, nail marks, dimensions, cap profiles and gate
choices remain **reconstructed** under L-1871-lots-3895. All art is drawn
procedurally in the existing lot materials.

## Walk the approaches

* Use east −372.86, north −2209.97, heading 235.59° for painted pickets
  and a plank path at `context1871_core_0184_017_s_01`.
* Use east −653.72, north −1882.72, heading 325.59° for iron and stone flags
  at `context1871_core_0240_008_n_03`. Look down about 8° in both views.

The gateposts sit inside the original fence endpoints. Open leaves turn
into the yard, clear of the path. They are static. A matching pair of runs
and at least 6.5 m of walk are required for a leaf. Wide entries take two
short leaves unless a hitching post would interfere. Hedges and rail fences
keep their gaps open. The sidewalk and gate centre stay in place.

`node --test tools/test_photo_fences_1871.mjs` checks the clear opening,
path dimensions and courses, tier transitions, fire, short and wide entries,
hitching posts and the changeover at a detail ring.
