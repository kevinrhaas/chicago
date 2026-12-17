# The trailer, locked 2026-12-17

The site trailer (`reel`) as the owner locked it on 2026-12-17 (83.7 s, Portage main theme). Everything
needed to reshoot its shots exactly, when the city improves, and to cut it again.

- `shots.json`: every shot of the cut, in order: its place in the trailer (`in`, `out`, seconds), and for
  each clip the take it comes from, where in the take it starts, its length and speed, and the cards
  over it. Written by `python3 cut.py --manifest shots.json`.
- `jobs/<take>.job.json`: the exact camera job of every take (keys, time of day, weather, setup), for
  `tools/site_films.mjs` (queue a job on a `--site --gpu --headed` server; see the takes README below).
  Each runs with Ultra on (`api.setUltra(true)`, `ultraState.drawn` true, 6144 shadow map).
- `cut.py`: the edit. Bars of the 140 bpm theme; segments, word wall timing, cards, grade, music fade.
  `python3 cut.py --draft` for a quick look, `python3 cut.py` for the final (motion-interpolated slow
  shots), `--only N[,M]` to re-render segments then `--concat` to rejoin.
- `cards.cjs`: the title cards and the word-wall words (Playwright; `NODE_PATH` to a playwright install).
- `make_plate.py`: the "Look closer" photograph plate, aligned to `1904-pullman-match`.

## Where the takes live

- `chicago-evidence`, branch `claude/project-thread-utvb8e`, `trailer-1217/` (clone it blobless and
  sparse: `--filter=blob:none`, sparse-checkout `trailer-1217/`):
  - `takes/`: the takes filmed for this trailer on the Mac GPU, each with its `.job.json` (copied here)
    and contact sheet; `takes/README.md` says what each shows and what was wrong in the build.
  - `takes-ultra/`: Ultra reshoots of the 16 Dec review archive's takes (`plates/`), from the jobs here
    whose `source` names the archive. `cut.py` uses them in place of `plates/` when the folder exists.
  - `plates/`, `data/`: the 16 Dec review archive's takes and tables (`takes.csv`, `keys.csv`, `shots.csv`).
- Branch `films-4176-out`, `scratch/films-4176/films/`: four earlier Ultra films the cut still uses
  (`t27-train-side`, `t29-horse-car-bridge`, `t31-garrison-column`, `t33-river-moon-1835`); their
  shots are described in `scratch/films-4176/shoot-kit.md` there. The theme is
  `scratch/films-4176/music/THEME-FINAL-portage-main-title.mp3`.

`cut.py` reads `TRAILER_EV` (the `trailer-1217/` folder), `TRAILER_F` (the films folder) and
`TRAILER_WORK` (cards, words, plate, `theme.mp3`, output).

## Reshooting a shot

1. Find it in `shots.json` (for example segment 8 is the word wall; `q-market` starts at 0.5 s).
2. Film `jobs/<take>.job.json` on a real GPU with the same rig: 1920x1080, 24 fps, detail full, Ultra on,
   name cards and target tag hidden. Jobs rebuilt from the archive carry a `state` note (the time and
   date the archive inherited from the take before it): set that time first.
3. Encode as the takes are (CRF 12, slow, yuv420p, BT.709, frame n = source frame n), replace the file,
   and run `cut.py` again. Lengths and starts in `shots.json` stay valid while the job is unchanged.

Rulings that shaped the cut (the owner, 2026-12-17): the word wall pops one name per shot and ends on
Ball grounds as just one of the list, then "The events."; one fire sweep gave way to the Sky Ride; no
year on the first card; Look closer uses the Pullman house photograph, not a view with an unbuilt coach
house; a fair ride you can ride (Flying Turns sign, then aboard the Cyclone); "Explore it." with the
emphasis on Explore; the music fades out before its rise and the title holds to the last frame.
