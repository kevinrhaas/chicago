# T-4121: 1871 train films with the rebuilt 4-4-0 (raw)

Filmed 2026-12-10 on the Mac (Metal GPU, PW_CHANNEL=chrome, Full detail, 1920x1080, 24 fps, 12 s each)
from kevinrhaas/chicago `claude/project-thread-gdj51y` @ 81a53f481 (PR 2801), with the T-4104 film tool
(films-4104-out scratch/films-4104/tools/site_films.mjs, copied to tools/site_films/t4121/, not committed there).

| film | trip | notes |
|---|---|---|
| 1871-lakefront-train | ic-in-038 | T-4104 job unchanged |
| 1871-engine-cab | ic-out-132 | cab eye lowered from 3.3 to 3.1 m (cab-track-h.js, CABH=3.1) so the roof eave clears the frame |
| 1871-train-ride-a | cbq-in-133 | T-4104 train-ride.json unchanged (the variant T-4104 shipped) |
| 1871-train-ride-b | pfwc-out-144 | T-4104 train-alongside.json; it lacked SIDE, filmed with SIDE=1 (SIDE=-1 is blocked by a dark car end) |
| 1871-engine-motion | ic-out-132 | new; standing 2 s at the Great Central depot then starting away; engine-side-track-final.js |

engine-side-track.js is the track as briefed; engine-side-track-final.js is what was filmed (right side,
4.6 m out, 1.5 m up, walking from 7 m to 3 m behind the engine's centre) because the briefed 7 m offset
sits inside the coach on the next track (right) or behind the platform and shed beams (left), and its
backward drift ends on the tender. Stills are the 2 s frame of each film (ffmpeg -ss 2 -frames:v 1).
skips.py: all clean except ride-b, two small camera hops at 6.4 s and 7.4 s (the coach moves smoothly;
the camera's ground-relative height steps).
