# 1933 on the phone, round 10: the far tiles, and what the round added (T-4637)

Measured 25 December 2026 with the method of
[round 9's note](fair_1933_phone_cost_2026-12-24.md): the same ten stands, 390x780 on Light at one
pixel a point, every draw counted, main pass plus the sun's pass. A software renderer, so no phone
frame times; no iPhone was measured. Light's ceiling is 1,305,000 triangles.

"Start" is the head of round 9. "Round 10" is the shared tree late in the round, with the other
nine streams' work in it. "Trimmed" is that same page a moment later with `farPieces` on.

## Triangles (draws), both passes, phone

| stand | start | round 10 | round 10, trimmed |
|---|---:|---:|---:|
| arrival | 1,381,944 (550) | 1,439,280 (541) | 1,056,326 (542) |
| Hall of Science | 753,742 (265) | 767,559 (248) | 734,027 (249) |
| Avenue of Flags | 1,372,880 (418) | 1,449,076 (418) | 1,047,251 (418) |
| Sky Ride | 561,885 (196) | 556,465 (196) | 559,128 (197) |
| Electrical court | 526,130 (190) | 533,783 (203) | 530,812 (203) |
| Midway | 694,559 (245) | 720,549 (228) | 685,437 (228) |
| Chrysler | 642,452 (241) | 631,533 (232) | 607,020 (240) |
| Travel and Transport | 786,791 (247) | 786,705 (226) | 767,683 (226) |
| Indiana Avenue | 840,210 (264) | 871,458 (277) | 821,679 (277) |
| parking lot, 23rd Street | 1,355,065 (431) | 1,414,284 (443) | 1,213,636 (443) |

Every stand is under the ceiling with the trim, the worst by 91,000. Without it three are over.
People and moving cars differ from one reading to the next by up to about 15,000 triangles (the
Sky Ride's small rise is that).

Desktop, 1280x800 on Full: arrival 4,012,430 to 3,210,581; Avenue of Flags 3,966,592 to
3,041,219; from the Sky Ride's deck height 2,513,666 to 2,452,194.

## What was drawn that nobody could see

At the arrival and on the Avenue of Flags the view runs the length of the fair, and three to four
kilometres of halls were drawn whole: every letter, sash bar and rail of a tile at 2 km, where a
metre is a third of a pixel. The Cyclone cost 34,400 triangles from 1.9 km and the Nash tower's
sixteen cars 21,700 from 3.7 km.

`farPieces` in `renderers/web/js/reach-1933.js` finds the separate pieces of a large mesh once,
at load, and lists them largest first in an index. From 300 m the view draws only those whose
front is worth half a pixel by half a pixel or more. The index is on the mesh only during that
draw, so taps, walking, the map and shadows use the mesh as built. 1893 and the other years do
not call it.

The two pictures were compared in one page, in one frame, pixel by pixel (304,200 pixels on the
phone; the largest of the three colour steps, of 255):

| view | pixels that differ by more than 8 | by more than 32 |
|---|---:|---:|
| phone: arrival / Avenue of Flags / 23rd Street lot | 10 / 2 / 10 | 1 / 1 / 2 |
| phone: the other seven stands, and Michigan Avenue | 0 | 0 |
| phone: Sky Ride deck height / 60 m over the rail land | 87 / 5 | 4 / 0 |
| desktop (1,024,000 pixels): arrival / Avenue of Flags | 143 / 7 | 23 / 0 |
| desktop: Sky Ride deck height / 60 m over the rail land | 107 / 132 | 0 / 0 |

It costs an index of about 7.4 MB on the phone's graphics card (20.3 MB on Full; a phone's page
copy goes at upload) and about half a second of a loaded test machine at load.

## What the round's streams added

| what | where it shows | triangles there, whole |
|---|---|---:|
| the Field Museum, Shedd Aquarium and Administration Building tile (T-4635) | Hall of Science, Indiana Avenue, 23rd Street lot | 15,000 to 18,000 |
| Olivet Baptist and Quinn Chapel (T-4623) | arrival, Avenue of Flags, Midway, Chrysler | 11,700 and 7,900 |
| Lakeside Press and the Coliseum (T-4623) | arrival, Avenue of Flags, 23rd Street lot | 9,700 and 7,600 |
| Mercy Hospital (T-4623) | arrival, Avenue of Flags | 7,900 |
| Eighth Regiment Armory (T-4623) | Midway, Chrysler, Travel and Transport | 3,600 |

## Memory, phone

| | start | round 10 |
|---|---:|---:|
| geometry on the card, arrival / after ten stands, MB | 261.2 / 278.5 | 275.9 / 297.5 |
| textures, arrival / after ten stands, MB | 69.5 / 127.3 | 64.9 / 127.3 |
| page arrays still held after ten stands, MB | 56.4 | 53.4 |

The 19 MB more geometry is the fair's halls (5.0), Olivet (2.4), Lakeside Press (2.1), Quinn
Chapel (1.7), Mercy and the Coliseum (1.5 each) and smaller things. Round 9's release of the page
copy holds: 227 MB is gone from the page after ten stands. `tools/test_phone_memory_1933.mjs`
now keeps it so.

## Still open

- 1933's geometry is still all 32-bit, and grew again this round.
- The Moulton house still brings about 60 MB of texture within about 105 m of it.
