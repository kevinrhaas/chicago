# T-4104 — fresh site films (raw output, not wired into the site)

Raw 1920x1080, 24 fps, H.264 (CRF 22-24) films filmed with `tools/site_films.mjs --gpu` (patched
copy in `tools/`) on Full detail, one browser at a time; 1904 from the published `--site` build.
Every film was checked with `tools/skips.py`. Nothing here is referenced by `site/` yet.

## films/

| File | Length | What it shows |
|---|---|---|
| 1871-clark-street.mp4 | 11.0 s | Clark Street, 8 Oct 1871, 16:00, the afternoon before the fire, horse cars running |
| 1871-dearborn-madison.mp4 | 11.0 s | Dearborn and Madison, 6 Oct 1871, 15:00, a slow rise past the corner |
| 1871-fire-firemen.mp4 | 11.0 s | 8 Oct 1871, 21:35, firemen in the burning street (camera kept 15 m+ from flame cards) |
| 1871-helm.mp4 | 12.0 s | at the helm of a river boat on the main stem, 6 Oct 1871 |
| 1871-train-ride.mp4 | 12.0 s | a train, gliding alongside a moving car |
| 1871-engine-cab.mp4 | 12.0 s | from the locomotive cab |
| 1871-lakefront-train.mp4 | 12.0 s | 6 Oct 1871, 08:25, an Illinois Central express on the lake-front trestle, seen from the water, Michigan Avenue behind |
| 1871-jaunt-flyin.mp4 | 13.0 s | the Great Fire jaunt fly-in, with the jaunt's on-screen UI (base telling) |
| 1904-greeting.mp4 | 12.0 s | UI: walking up to Charles Nelson, coachman, outline, greeting, his card |
| 1904-rain.mp4 | 10.0 s | Prairie Avenue in rain |
| 1904-snowfall.mp4 | 12.0 s | 16 Jan 1904, 16:50→17:12 time-lapse, snow, lamps coming on (deflickered) |
| 1904-night-people.mp4 | 11.0 s | 15 Oct 1904, 19:00, west sidewalk, neighbours at their gates |
| 1835-moon.mp4 | 12.0 s | 8 Jul 1835, 22:30, moonrise and moon glade on the river |
| 1812-column.mp4 | 12.0 s | the column marching out, 15 Aug 1812 |
| 1812-battle.mp4 | 11.0 s | battle jaunt (Adult telling `battle-of-fort-dearborn`), warriors rising over the bank; no violence, the wagons kept out of frame |
| hero.mp4 | 38.5 s | silent home loop, dissolving shot to shot and back to its first (includes the lake-front train) |
| reel.mp4 | 70.1 s | trailer: people, the years (1871 "The Great Fire"), fire street, weather and night, fly-in, three trains (lake front, alongside, engine cab), battle beat, "Walk into Chicago's past." |

## stills/

- `<film>.jpg`: one bare 1920x1080 poster per film (the fly-in's is a bare aerial of the barn fire).
- `ui-*.jpg`: 1280x800 UI stills — creator, reading (Adult), settings search, map ring, guide me,
  newspaper, Great Fire jaunt preview, weather.

## tools/

The T-4104 copies of the site-films tools (`README-T3744.md` is the earlier plan notes) and, in
`helpers/`, the job files and scripts used to drive the film servers (`q.py CTL JOB|@file`,
`restart2.sh YEAR`, `greet.py`, `jobs/*`). Patch in `site_films.mjs`: `walk:true` keeps the walker
on foot (so the use-outline shows), `abs:true` holds the height, `each` runs JS per frame.
