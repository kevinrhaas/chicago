# 1933 on the phone: what rounds 7 and 8 cost, and what was cut (T-4609)

Measured 24 and 25 December 2026. Four trees at the same ten stands: `dev` before round 7,
the head of round 8, the round 9 tree at the end of the work (all streams), and that tree's
trims plus the proposals below laid over round 8 ("proposed"). Phone is 390x780 on Light at one
pixel a point, the ratio a phone starts at; desktop is 1280x800 on Full.

These are counts from the renderer (every draw wrapped, main pass plus the sun's pass) and
bytes of the arrays held. They come from a software renderer, so there are no phone frame times
here, and no iPhone was measured. Light's ceiling is 1,305,000 triangles.

## Phone, triangles (draws), both passes

| stand | dev | round 8 | round 9 | round 8 + trims + proposals |
|---|---:|---:|---:|---:|
| arrival | 1,645,246 (534) | 2,050,666 (576) | 1,555,798 (567) | 1,205,209 (551) |
| Hall of Science | 965,942 (240) | 1,155,086 (272) | 901,698 (258) | 702,074 (240) |
| Avenue of Flags | 1,544,801 (406) | 1,932,521 (443) | 1,475,242 (443) | 1,170,810 (414) |
| Sky Ride | 775,897 (199) | 925,075 (200) | 704,732 (210) | 485,427 (177) |
| Electrical court | 761,062 (168) | 924,530 (205) | 680,094 (199) | 470,017 (181) |
| Midway | 913,081 (217) | 1,244,737 (260) | 854,752 (260) | 607,732 (239) |
| Chrysler | 805,773 (170) | 1,142,782 (245) | 831,883 (250) | 544,238 (235) |
| Travel and Transport | 963,078 (184) | 1,234,360 (216) | 941,726 (262) | 677,201 (209) |
| Indiana Avenue | 1,059,463 (254) | 1,261,455 (279) | 1,030,171 (280) | 800,237 (266) |
| parking lot, 23rd Street | 2,079,115 (427) | 1,932,407 (461) | 1,607,324 (438) | 1,263,366 (428) |

Round 9 is below round 8 at every stand, though the other streams added to it, and below `dev`
at all but Chrysler. It is still over Light's ceiling at the arrival, the Avenue of Flags and the
23rd Street lot. With the five proposals the same readings come to about 1,297,000, 1,307,000
and 1,322,000 (worked out, not run).

Desktop at the arrival, main + sun: dev 3,597,687 + 436,117; round 8 4,230,707 + 517,753;
round 9 3,516,087 + 504,695.

## What had grown, and what was done

Most of it was the South Side and the rail land drawn whole from the fair, a kilometre off.
`renderers/web/js/reach-1933.js` now draws a small piece only while its front would cover about
2.5 x 2.5 pixels, and a long strip only in the stretch near the eye.

| at the arrival, phone | round 8 | now |
|---|---:|---:|
| parked cars | 190,190 | 50,050 |
| South Side sheds, steps, posts, fences, weeds and the rest | about 240,000 fewer | |
| moving cars (sedans, coupes) | 89,208 | 2,412 |
| streetcar rails and poles | 95,736 | 0 |

A car in a lot more than 450 m off (800 m on Full) is a ten-triangle block in its own paint.
Nothing else changed form. Pairs at the ten stands and at six long views (down Indiana Avenue,
the Sky Ride's deck height, 60 m over the rail land, the yards, Michigan Avenue) show no
difference but the clouds and the walking crowd.

## Memory

| phone at the arrival | dev | round 8 | round 9 |
|---|---:|---:|---:|
| geometry, MB | 208.1 | 233.6 | 251.2 |
| textures, MB | 57.3 | 63.0 | 66.2 |

The trims do not lower this. The larger matter: the page keeps its own copy of the geometry
after the graphics card has it, 228 MB at the arrival and 244 MB after ten stands. 1871 has let
its copy go on a phone since T-4001 and T-4009; 1933 was never listed. With 1933 listed
(two lines in main.js, tried in a scratch tree over round 8) the copy at the first Indiana
Avenue stand falls from 194 MB to 27 MB, with 15 MB more held packed as 5 MB. No picture changed, no page error, and a tap still named what it hit.

## The first 20 seconds at the arrival, phone

The software renderer draws about 1.5 frames a second, so read the frames, not the seconds.

| | first bodies | 5 s | 10 s | 20 s |
|---|---|---|---|---|
| dev | 3 at frame 3 (3.5 s) | 3-4 bodies | 3-4 + 500 far figures | 3-4 + 500 |
| round 8 | 21 at frame 3 (2.6 s) | 20 + 500 | 20 + 500 | about 20 + 500 |
| round 9 | 21 at frame 3 (1.9 s) | 20 + 500 | 19 + 500 | 17 + 499, then 40 at 23 s |

## Still open

- main.js: let go of 1933's page arrays on a phone (above).
- One-line reaches for the Illinois Central coaches, the Prairie Avenue lot, the walks' brick
  edging, the coach lanes, and the test track's two drivers: 165,000 to 284,000 triangles a stand.
- 1933's geometry is all 32-bit. Normals and colours in the smaller forms compact-streams.js
  already has would take perhaps a fifth or more off the 251 MB (an estimate).
- The Prairie Avenue lot is 59 cars merged into 9.7 MB; instances would hold it in a fraction.
- The Moulton house brings 64 MB of texture while the visitor is within about 105 m.
