# Trailer update shots, 24 Dec 2026

New takes for the trailer and home page update: the owner asked for the 1871 ball game, Buffalo Bill's
Wild West, fireworks and lit night shots, plus other striking new features, filmed as fly-overs,
orbits, dollies and pans. These are added to the locked 17 Dec cut. They do not replace it.

Each `<id>.job.json` here is a starting camera, not a final one. `what` says what the shot must show.
`keys` are first guesses from the data (coordinates below). Frame each one with stills before you film it.

## Rig (same as the locked trailer)

`tools/site_films.mjs --site --gpu --headed --year <year> --ctl <dir> --view 1920x1080 --detail full`,
one server per year, 24 fps, Ultra on (the setup calls `api.setUltra(true)`; check `ultra` in the
answer is true and `shadowMap` is 6144). Name cards and the target tag are hidden. Encode takes as the
others: CRF 12, slow, yuv420p, BT.709, with frame n = source frame n.

## Where things are (scene metres, e east / n north)

- 1871 ball grounds, Lake Park: home plate (1157, -297); main stand along n -283 from e 1144 to 1198,
  behind the plate; the field runs south and east. Game on 1871-09-29 (Boston), players out ~15:05-17:05.
- 1893 Wild West arena: centre about (4049, -11692); riders' track radius 53-67 m. Shows 15:00 and
  20:00 (T-4633, the show's 1893 advertisement); the performance is a 132 s loop from the show's start:
  Grand Review 2-50 s, the Indian riders' RACE 29-56 s, the BUFFALO HUNT 47-104 s (the herd on the
  arena's north half 56-92 s, Cody and four riders beside it from 68 s), Salute 120-132 s.
  The show's `seek(seconds)` opens the loop at a moment. These jobs were shot on the 72 s loop.
- 1893 fireworks: launch platform in the lake at (5450, -11570). 4 July 1893 show 20:55-22:00 with every
  set piece: balloon 2-9 min in, flag 7-11, jerbs 13-20, wheel 24-27, Washington 31-35, arms 44-48;
  finale at the end. Regular nights are Tuesdays and Saturdays, 21:00-22:00.
- 1893 Court of Honor / Grand Basin around (4760-5100, -11880); Ferris Wheel hub (3202, -11099), ~44 m up;
  Battleship Illinois (5054, -11031); caravels by La Rábida (5314, -11949); captive balloon (2922, -11062).
- 1933: Sky Ride area (2420, -2905); North Entrance (1977, -2195); Chrysler test track oval between
  (2338, -5372) and (2379, -5534); searchlight battery (2812, -6125). Lights come on at dusk.

## What good looks like

Moving camera on every shot (no static frames), subject sharp and centred by mid-shot, nothing popping
in, no camera inside a wall, tree or person. Night shots must read as night with the lights the point of
the shot. Several shots of each subject from different sides are welcome: the cut picks the best.

## Filmed, 24 Dec

The job files here are now the final cameras of the filmed takes, with `1893-fireworks-washington` added as a
second angle. Moving subjects are cued in each job's `start` on the film's frozen clock (ball game clock, Wild
West loop phase, balloon lift-off, a Chrysler test car before the hump), so a re-run gives the same take.
`1904-house-inside` walks in the Marshall Field house (1905 Prairie) front door; `1871-court-house-dome` enters
the Court House and cranes up in the Circuit Court room. The takes, their contact sheets and notes on what looked
wrong in the app are in kevinrhaas/chicago-evidence, branch `claude/project-thread-ntngja`, `trailer-1224/takes/`.
